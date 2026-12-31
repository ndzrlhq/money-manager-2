import { getActiveRows } from '../../db/dexieClient.js';
import { getOutboxCount, localInsert, localUpdate, localSoftDelete, generateUUID } from '../../db/outboxQueue.js';
import { getPendingConflicts } from '../../db/conflictResolver.js';
import { getCurrentUser, signInWithEmail, signOut } from '../../platform/supabaseClient.js';
import {
  formatRupiah,
  calculateAccountBalances,
  groupBalances,
  calculateComputedGoals,
} from '../../domain/balanceCalculator.js';
import { classifyPeriods, calculatePeriodBudgetTree, findPeriodByDate, toLocalYmd } from '../../domain/budgetEngine.js';
import { simulateLoan, evaluateLoanRationality } from '../../domain/loanSimulator.js';
import {
  openAddAkunModal,
  openAddKategoriModal,
  openEditKategoriModal,
  openAddGoalModal,
  openAddGroceryModal,
  openAddMaintenanceModal,
  openEditMaintenanceModal,
  openAddLinkModal,
} from '../components/masterCrudModals.js';
import { enhanceNeoControls, parseRupiahInput, formatRupiahDigits } from '../components/neoControls.js';
import { neoConfirm, showNeoToast } from '../components/neoFeedback.js';
import { uiIcon, getCategoryIconHtml } from '../components/icons.js';

let activeSection = 'menu'; // 'menu' | 'kategori' | 'maintenance' | 'goals' | 'simulasi' | 'groceries' | 'links' | 'sync'
let katSearch = '';
let katTypeFilter = 'Semua';
let expandedManageCatIds = new Set();
let maintSearch = '';
let maintStatusFilter = 'Semua';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatShortDateYmd(ymd) {
  if (!ymd) return '-';
  const parts = String(ymd).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return String(ymd);
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function headerHtml(title, theme, showBack = false) {
  return (
    '<header class="page-header">' +
    '<div style="display:flex; align-items:center; gap:10px;">' +
    (showBack
      ? '<button type="button" class="neo-btn-icon" data-role="back" aria-label="Kembali">' +
        uiIcon('back', 18) +
        '</button>'
      : '') +
    '<h1 class="page-title">' + escapeHtml(title) + '</h1>' +
    '</div>' +
    '<button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">' +
    '<span class="theme-switch-thumb">' + uiIcon(theme === 'dark' ? 'moon' : 'sun', 14) + '</span>' +
    '</button>' +
    '</header>'
  );
}

export async function renderLainnyaPage(
  container,
  { currentActorId = null, theme = 'light', onToggleTheme, onAuthChange, onManualSync, onOpenConflict } = {}
) {
  const [
    user,
    members,
    accounts,
    categories,
    transactions,
    goals,
    groceries,
    links,
    periods,
    budgetInputs,
    bills,
    billDetails,
    incomeEstimates,
    maintenanceAgendas,
    outboxCount,
    pendingConflicts,
  ] = await Promise.all([
    getCurrentUser(),
    getActiveRows('anggota_keluarga'),
    getActiveRows('akun_keuangan'),
    getActiveRows('kategori'),
    getActiveRows('transaksi'),
    getActiveRows('goals_tabungan'),
    getActiveRows('groceries'),
    getActiveRows('link_penting'),
    getActiveRows('periode_budget'),
    getActiveRows('budget_bulanan'),
    getActiveRows('tagihan_cicilan'),
    getActiveRows('detail_tagihan_periode'),
    getActiveRows('estimasi_pemasukkan'),
    getActiveRows('agenda_maintenance'),
    getOutboxCount(),
    getPendingConflicts(),
  ]);

  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));

  const rerender = () =>
    renderLainnyaPage(container, {
      currentActorId,
      theme,
      onToggleTheme,
      onAuthChange,
      onManualSync,
      onOpenConflict,
    });

  const bindCommon = () => {
    enhanceNeoControls(container);
    container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
      if (onToggleTheme) onToggleTheme();
    });
    container.querySelector('[data-role="back"]')?.addEventListener('click', () => {
      activeSection = 'menu';
      rerender();
    });
    const modalMap = {
      akun: openAddAkunModal,
      kategori: openAddKategoriModal,
      goal: openAddGoalModal,
      grocery: openAddGroceryModal,
      maintenance: openAddMaintenanceModal,
      link: openAddLinkModal,
    };
    for (const btn of container.querySelectorAll('[data-add]')) {
      btn.addEventListener('click', () => {
        const fn = modalMap[btn.dataset.add];
        if (fn) fn({ currentActorId, onSaved: rerender });
      });
    }
  };

  if (activeSection === 'menu') {
    const items = [
      { id: 'kategori', icon: uiIcon('tag', 18), title: 'Kelola Kategori', desc: 'Kategori utama, sub kategori, edit & hapus' },
      { id: 'maintenance', icon: uiIcon('wrench', 18), title: 'Kelola Jadwal Maintenance', desc: 'Jadwal perawatan aset, edit & tandai selesai' },
      { id: 'goals', icon: uiIcon('target', 18), title: 'Goals Tabungan', desc: 'Progres dihitung otomatis dari transaksi' },
      { id: 'simulasi', icon: uiIcon('calc', 18), title: 'Simulasi Cicilan / KPR', desc: 'Kalkulator Flat & Anuitas + evaluasi budget' },
      { id: 'groceries', icon: uiIcon('cart', 18), title: 'Groceries', desc: 'Daftar belanja dinamis & Checkout otomatis' },
      { id: 'links', icon: uiIcon('link', 18), title: 'Link Penting', desc: 'Direktori tautan dokumen keluarga' },
    ];

    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Lainnya', theme, false) +
      '<div class="tx-list">' +
      items
        .map(
          (item) =>
            '<button type="button" class="neo-card tx-row" data-nav="' + item.id + '" style="border:none; width:100%; text-align:left;">' +
            '<div class="squircle-icon">' + item.icon + '</div>' +
            '<div class="tx-body">' +
            '<div class="tx-title">' + escapeHtml(item.title) + '</div>' +
            '<div class="meta-text">' + escapeHtml(item.desc) + '</div>' +
            '</div>' +
            '<span class="meta-text">' + uiIcon('chevronRight', 16) + '</span>' +
            '</button>'
        )
        .join('') +
      '</div>' +

      '</div>';

    bindCommon();
    for (const btn of container.querySelectorAll('[data-nav]')) {
      btn.addEventListener('click', () => {
        activeSection = btn.dataset.nav;
        rerender();
      });
    }
    return;
  }

  if (activeSection === 'kategori') {
    const q = katSearch.trim().toLowerCase();
    const l1Cats = categories.filter((c) => !c.parent_id);
    const subsByParent = new Map();
    for (const c of categories) {
      if (!c.parent_id) continue;
      if (!subsByParent.has(c.parent_id)) subsByParent.set(c.parent_id, []);
      subsByParent.get(c.parent_id).push(c);
    }

    const filteredL1 = l1Cats
      .filter((c) => {
        if (katTypeFilter !== 'Semua' && c.tipe !== katTypeFilter) return false;
        if (!q) return true;
        const subs = subsByParent.get(c.id_kategori) || [];
        const subMatch = subs.some((s) => s.nama_kategori.toLowerCase().includes(q));
        return c.nama_kategori.toLowerCase().includes(q) || subMatch;
      })
      .sort((a, b) => (a.nama_kategori || '').localeCompare(b.nama_kategori || '', 'id'));

    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Kelola Kategori', theme, true) +
      '<button type="button" class="neo-btn neo-btn-amber" data-add="kategori" style="width:100%;">+ Tambah Kategori</button>' +
      '<input type="search" class="neo-input" data-role="kat-search" value="' + escapeHtml(katSearch) + '" placeholder="Cari kategori atau sub kategori..." />' +
      '<div class="chip-row">' +
      ['Pengeluaran', 'Pemasukkan', 'Cicilan', 'Transfer']
        .map(
          (t) =>
            '<button type="button" class="neo-chip ' + (katTypeFilter === t ? 'active' : '') + '" data-kat-type="' + t + '">' + t + '</button>'
        )
        .join('') +
      '</div>' +
      '<div class="chip-row" style="margin-top:-6px;">' +
      '<button type="button" class="neo-chip" data-kat-type="Semua">Reset Filter</button>' +
      '</div>' +
      (filteredL1.length === 0
        ? '<section class="neo-card"><div class="meta-text">Tidak ada kategori yang cocok.</div></section>'
        : '<div class="tx-list">' +
          filteredL1
            .map((c) => {
              const allSubs = (subsByParent.get(c.id_kategori) || []).sort((a, b) =>
                (a.nama_kategori || '').localeCompare(b.nama_kategori || '', 'id')
              );
              const visibleSubs = q
                ? allSubs.filter(
                    (s) =>
                      s.nama_kategori.toLowerCase().includes(q) ||
                      c.nama_kategori.toLowerCase().includes(q)
                  )
                : allSubs;
              const isExpanded = expandedManageCatIds.has(c.id_kategori) || (Boolean(q) && visibleSubs.length > 0);
              return (
                '<section class="neo-accordion-card ' + (isExpanded ? 'is-expanded' : '') + '">' +
                '<div class="neo-accordion-header" data-toggle-manage-cat="' + escapeHtml(c.id_kategori) + '" style="padding:14px 16px;">' +
                '<div class="tx-row" style="min-height:44px;">' +
                getCategoryIconHtml(c.nama_kategori, c.tipe, 40) +
                '<div class="tx-body">' +
                '<div class="tx-title" style="display:flex;align-items:center;gap:6px;">' +
                '<span>' + escapeHtml(c.nama_kategori) + '</span>' +
                '<span class="neo-accordion-chevron">' + uiIcon('chevronDown', 14) + '</span>' +
                '</div>' +
                '<div class="meta-text">' + escapeHtml(c.tipe) + ' • ' + allSubs.length + ' sub kategori</div>' +
                '</div>' +
                '<div style="display:flex; gap:6px;">' +
                '<button type="button" class="neo-btn-icon" data-edit-kat="' + escapeHtml(c.id_kategori) + '" aria-label="Edit">' + uiIcon('edit', 16) + '</button>' +
                '<button type="button" class="neo-btn-icon neo-btn-danger" data-del-kat="' + escapeHtml(c.id_kategori) + '" aria-label="Hapus">' + uiIcon('trash', 16) + '</button>' +
                '</div>' +
                '</div>' +
                '</div>' +
                (isExpanded
                  ? '<div class="neo-accordion-body">' +
                    (visibleSubs.length === 0
                      ? '<div class="meta-text">Belum memiliki sub kategori.</div>'
                      : '<div class="tx-list">' +
                        visibleSubs
                          .map(
                            (sub) =>
                              '<div class="budget-sub-item">' +
                              '<div class="tx-row" style="min-height:38px; cursor:default;">' +
                              getCategoryIconHtml(sub.nama_kategori, sub.tipe, 32) +
                              '<div class="tx-body">' +
                              '<div class="tx-title" style="font-size:0.875rem;">' + escapeHtml(sub.nama_kategori) + '</div>' +
                              '<div class="meta-text">' +
                              escapeHtml(sub.tipe) +
                              (sub.pemilik_tagihan ? ' • ' + escapeHtml(memberMap.get(sub.pemilik_tagihan) || sub.pemilik_tagihan) : '') +
                              '</div>' +
                              '</div>' +
                              '<div style="display:flex; gap:6px;">' +
                              '<button type="button" class="neo-btn-icon" style="width:36px;height:36px;" data-edit-kat="' + escapeHtml(sub.id_kategori) + '" aria-label="Edit">' + uiIcon('edit', 15) + '</button>' +
                              '<button type="button" class="neo-btn-icon neo-btn-danger" style="width:36px;height:36px;" data-del-kat="' + escapeHtml(sub.id_kategori) + '" aria-label="Hapus">' + uiIcon('trash', 15) + '</button>' +
                              '</div>' +
                              '</div>' +
                              '</div>'
                          )
                          .join('') +
                        '</div>') +
                    '</div>'
                  : '') +
                '</section>'
              );
            })
            .join('') +
          '</div>') +
      '</div>';

    bindCommon();
    container.querySelector('[data-role="kat-search"]')?.addEventListener('input', (e) => {
      katSearch = e.target.value;
      rerender();
    });
    for (const chip of container.querySelectorAll('[data-kat-type]')) {
      chip.addEventListener('click', () => {
        katTypeFilter = chip.dataset.katType;
        rerender();
      });
    }
    for (const header of container.querySelectorAll('[data-toggle-manage-cat]')) {
      header.addEventListener('click', () => {
        const id = header.dataset.toggleManageCat;
        if (expandedManageCatIds.has(id)) expandedManageCatIds.delete(id);
        else expandedManageCatIds.add(id);
        rerender();
      });
    }
    for (const btn of container.querySelectorAll('[data-edit-kat]')) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cat = categories.find((c) => c.id_kategori === btn.dataset.editKat);
        if (cat) openEditKategoriModal(cat, { currentActorId, onSaved: rerender });
      });
    }
    for (const btn of container.querySelectorAll('[data-del-kat]')) {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const cat = categories.find((c) => c.id_kategori === btn.dataset.delKat);
        if (!cat) return;
        const ok = await neoConfirm({
          title: 'Hapus Kategori',
          message: `Hapus kategori "${cat.nama_kategori}"?`,
          confirmLabel: 'Hapus',
          cancelLabel: 'Batal',
          danger: true,
        });
        if (!ok) return;
        await localSoftDelete('kategori', cat.id_kategori, currentActorId);
        showNeoToast('Kategori dihapus.', { type: 'success' });
        rerender();
      });
    }
    return;
  }

  if (activeSection === 'maintenance') {
    const q = maintSearch.trim().toLowerCase();
    const filteredMaint = maintenanceAgendas
      .filter((m) => {
        if (maintStatusFilter === 'Aktif' && m.is_completed) return false;
        if (maintStatusFilter === 'Selesai' && !m.is_completed) return false;
        if (!q) return true;
        return (
          (m.judul || '').toLowerCase().includes(q) ||
          (m.kategori_aset || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.tgl_jatuh_tempo || '').localeCompare(b.tgl_jatuh_tempo || ''));

    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Kelola Jadwal Maintenance', theme, true) +
      '<button type="button" class="neo-btn neo-btn-amber" data-add="maintenance" style="width:100%;">+ Tambah Maintenance</button>' +
      '<input type="search" class="neo-input" data-role="maint-search" value="' + escapeHtml(maintSearch) + '" placeholder="Cari judul atau aset..." />' +
      '<div class="chip-row">' +
      ['Aktif', 'Selesai']
        .map(
          (s) =>
            '<button type="button" class="neo-chip ' + (maintStatusFilter === s ? 'active' : '') + '" data-maint-status="' + s + '">' + s + '</button>'
        )
        .join('') +
      '</div>' +
      '<div class="chip-row" style="margin-top:-6px;">' +
      '<button type="button" class="neo-chip" data-maint-status="Semua">Reset Filter</button>' +
      '</div>' +
      (filteredMaint.length === 0
        ? '<section class="neo-card"><div class="meta-text">Tidak ada jadwal maintenance yang cocok.</div></section>'
        : '<div class="tx-list">' +
          filteredMaint
            .map(
              (m) =>
                '<section class="neo-card tx-row" style="cursor:default;">' +
                '<span class="squircle-icon" style="color:' + (m.is_completed ? 'var(--income-text)' : 'var(--brand-amber)') + ';">' + uiIcon('wrench', 18) + '</span>' +
                '<div class="tx-body">' +
                '<div class="tx-title">' + escapeHtml(m.judul) + '</div>' +
                '<div class="meta-text tabular-nums">' +
                escapeHtml(m.kategori_aset || 'Umum') +
                ' • ' + escapeHtml(formatShortDateYmd(toLocalYmd(m.tgl_jatuh_tempo))) +
                ' • ' + formatRupiah(m.estimasi_biaya) +
                (m.is_completed ? ' • Selesai' : '') +
                '</div>' +
                '</div>' +
                '<div style="display:flex; gap:6px;">' +
                '<button type="button" class="neo-btn-icon" data-edit-maint="' + escapeHtml(m.id_agenda) + '" aria-label="Edit">' + uiIcon('edit', 16) + '</button>' +
                '<button type="button" class="neo-btn-icon neo-btn-danger" data-del-maint="' + escapeHtml(m.id_agenda) + '" aria-label="Hapus">' + uiIcon('trash', 16) + '</button>' +
                '</div>' +
                '</section>'
            )
            .join('') +
          '</div>') +
      '</div>';

    bindCommon();
    container.querySelector('[data-role="maint-search"]')?.addEventListener('input', (e) => {
      maintSearch = e.target.value;
      rerender();
    });
    for (const chip of container.querySelectorAll('[data-maint-status]')) {
      chip.addEventListener('click', () => {
        maintStatusFilter = chip.dataset.maintStatus;
        rerender();
      });
    }
    for (const btn of container.querySelectorAll('[data-edit-maint]')) {
      btn.addEventListener('click', () => {
        const ag = maintenanceAgendas.find((m) => m.id_agenda === btn.dataset.editMaint);
        if (ag) openEditMaintenanceModal(ag, { currentActorId, onSaved: rerender });
      });
    }
    for (const btn of container.querySelectorAll('[data-del-maint]')) {
      btn.addEventListener('click', async () => {
        const ag = maintenanceAgendas.find((m) => m.id_agenda === btn.dataset.delMaint);
        if (!ag) return;
        const ok = await neoConfirm({
          title: 'Hapus Jadwal Maintenance',
          message: `Hapus jadwal "${ag.judul}"?`,
          confirmLabel: 'Hapus',
          cancelLabel: 'Batal',
          danger: true,
        });
        if (!ok) return;
        await localSoftDelete('agenda_maintenance', ag.id_agenda, currentActorId);
        showNeoToast('Jadwal maintenance dihapus.', { type: 'success' });
        rerender();
      });
    }
    return;
  }

  if (activeSection === 'goals') {
    const computed = [...calculateComputedGoals(goals, transactions)].sort((a, b) =>
      String(a.nama_goal || '').localeCompare(String(b.nama_goal || ''), 'id')
    );
    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Goals Tabungan', theme, true) +
      '<button type="button" class="neo-btn neo-btn-amber" data-add="goal" style="width:100%;">+ Tambah Goal</button>' +
      (computed.length === 0
        ? '<section class="neo-card"><div class="meta-text">Belum ada target tabungan.</div></section>'
        : computed
            .map(
              (g) =>
                '<section class="neo-card" style="display:flex; flex-direction:column; gap:8px;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center;">' +
                '<strong>' + escapeHtml(g.nama_goal) + '</strong>' +
                '<span class="meta-text">' + escapeHtml(g.status) + '</span>' +
                '</div>' +
                '<div class="neo-progress-track"><div class="neo-progress-fill" style="width:' + g.persentase_progres + '%"></div></div>' +
                '<div style="display:flex; justify-content:space-between; font-size:0.8125rem;">' +
                '<span class="meta-text tabular-nums">' + formatRupiah(g.nominal_terkumpul_computed) + ' (' + g.persentase_progres + '%)</span>' +
                '<strong class="tabular-nums">' + formatRupiah(g.target_nominal) + '</strong>' +
                '</div>' +
                '</section>'
            )
            .join('')) +
      '</div>';
    bindCommon();
    return;
  }

  if (activeSection === 'simulasi') {
    const { aktif } = classifyPeriods(periods);
    const budgetSummary = calculatePeriodBudgetTree({
      periode: aktif,
      categories,
      budgetInputs,
      bills,
      billDetails,
      transactions,
      incomeEstimates,
      maintenanceAgendas,
    });
    const totalCicilanAktif = bills
      .filter((b) => b.status_aktif && b.tipe === 'Cicilan')
      .reduce((acc, b) => acc + Number(b.nominal || 0), 0);

    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Simulasi Cicilan / KPR', theme, true) +
      '<form class="neo-card" data-role="loan-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="harga" placeholder="Harga / Pokok (Rp)" value="300000000" />' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="dp" placeholder="DP / Uang Muka (Rp)" value="60000000" />' +
      '<input class="neo-input tabular-nums" type="number" name="tenor" placeholder="Tenor (bulan)" value="120" required />' +
      '<input class="neo-input tabular-nums" type="number" step="0.1" name="bunga" placeholder="Bunga (% per tahun)" value="7.5" />' +
      '<select class="neo-input" name="metode"><option value="Anuitas">Anuitas</option><option value="Flat">Flat</option></select>' +
      '<button type="submit" class="neo-btn neo-btn-amber">Hitung Simulasi</button>' +
      '</form>' +
      '<section class="neo-card" data-role="loan-result"><div class="meta-text">Masukkan angka lalu ketuk Hitung Simulasi. Tidak disimpan ke database.</div></section>' +
      '</div>';

    bindCommon();
    container.querySelector('[data-role="loan-form"]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const sim = simulateLoan({
        hargaPokok: parseRupiahInput(fd.get('harga')),
        dp: parseRupiahInput(fd.get('dp')),
        tenorBulan: fd.get('tenor'),
        bungaTahunanPersen: fd.get('bunga'),
        metode: fd.get('metode'),
      });
      const evalRes = evaluateLoanRationality({
        cicilanBaru: sim.cicilanBulanan,
        estimasiPemasukkan: budgetSummary.totalEstimasiPemasukkan,
        grandTotalBudget: budgetSummary.grandTotalBudget,
        totalCicilanAktif,
      });
      const colorClass = evalRes.status === 'Rasional' ? 'amount-income' : 'amount-expense';
      container.querySelector('[data-role="loan-result"]').innerHTML =
        '<div style="display:flex; flex-direction:column; gap:8px;">' +
        '<div style="display:flex; justify-content:space-between;"><span class="meta-text">Cicilan / Bulan</span><strong class="tabular-nums">' + formatRupiah(sim.cicilanBulanan) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between;"><span class="meta-text">Total Bunga</span><strong class="tabular-nums">' + formatRupiah(sim.totalBunga) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between;"><span class="meta-text">Rasio Cicilan</span><strong class="tabular-nums">' + evalRes.rasioCicilanPersen + '%</strong></div>' +
        '<div style="display:flex; justify-content:space-between;"><span class="meta-text">Sisa Headroom</span><strong class="tabular-nums">' + formatRupiah(evalRes.headroomBulanan) + '</strong></div>' +
        '<div style="display:flex; justify-content:space-between;"><span class="meta-text">Status</span><strong class="' + colorClass + '">' + evalRes.status + '</strong></div>' +
        '</div>';
    });
    return;
  }

  if (activeSection === 'groceries') {
    const checkedItems = groceries.filter((g) => g.is_checked);
    const totalChecked = checkedItems.reduce(
      (acc, g) => acc + Number(g.nominal_aktual ?? g.estimasi_harga ?? 0),
      0
    );
    const totalEstimasiAll = groceries.reduce(
      (acc, g) => acc + Number(g.estimasi_harga ?? 0),
      0
    );
    const activeAccounts = accounts
      .filter((a) => a.status_aktif !== false && a.jenis_akun !== 'Kartu Kredit')
      .sort((a, b) => String(a.nama_akun || '').localeCompare(String(b.nama_akun || ''), 'id'));

    const catById = new Map(categories.map((c) => [c.id_kategori, c]));
    const rootGroups = new Map();

    for (const item of groceries) {
      const cat = catById.get(item.id_kategori);
      const isSub = Boolean(cat && cat.parent_id && catById.has(cat.parent_id));
      const rootCat = isSub ? catById.get(cat.parent_id) : cat;
      const rootId = rootCat ? rootCat.id_kategori : '__lainnya__';
      const rootName = rootCat ? rootCat.nama_kategori : 'Lainnya';
      const subId = isSub ? cat.id_kategori : '__direct__';
      const subName = isSub ? cat.nama_kategori : '';

      if (!rootGroups.has(rootId)) {
        rootGroups.set(rootId, { id: rootId, name: rootName, subs: new Map() });
      }
      const rg = rootGroups.get(rootId);
      if (!rg.subs.has(subId)) {
        rg.subs.set(subId, { id: subId, name: subName, items: [] });
      }
      rg.subs.get(subId).items.push(item);
    }

    const sortedRoots = [...rootGroups.values()].sort((a, b) =>
      String(a.name).localeCompare(String(b.name), 'id')
    );

    const renderGroceryItemRow = (item) =>
      '<div class="tx-row" style="align-items:center; gap:10px; padding:10px 0;">' +
      '<input type="checkbox" data-check-id="' + escapeHtml(item.id_item) + '" ' + (item.is_checked ? 'checked' : '') + ' style="width:20px; height:20px; flex-shrink:0;" />' +
      '<div class="tx-body" style="min-width:0;">' +
      '<div class="tx-title">' + escapeHtml(item.nama_barang) + ' (' + escapeHtml(item.jumlah) + ')</div>' +
      '<div class="meta-text">' + (item.is_rutin ? 'Rutin' : 'Sekali beli') + ' • Est ' + formatRupiah(item.estimasi_harga) + '</div>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" data-aktual-id="' + escapeHtml(item.id_item) + '" value="' + escapeHtml(formatRupiahDigits(item.nominal_aktual ?? item.estimasi_harga ?? 0)) + '" style="width:108px; min-height:36px; padding:4px 8px; font-size:0.8125rem;" />' +
      '<button type="button" data-del-grocery="' + escapeHtml(item.id_item) + '" style="border:none; background:transparent; color:var(--expense, #dc2626); font-size:0.72rem; cursor:pointer; padding:0;">Hapus</button>' +
      '</div>' +
      '</div>';

    const groupedHtml = sortedRoots
      .map((rg) => {
        const sortedSubs = [...rg.subs.values()].sort((a, b) =>
          String(a.name).localeCompare(String(b.name), 'id')
        );
        const subBlocks = sortedSubs
          .map((sg) => {
            const sortedItems = [...sg.items].sort((a, b) =>
              String(a.nama_barang || '').localeCompare(String(b.nama_barang || ''), 'id')
            );
            const subHeader = sg.name
              ? '<div class="meta-text" style="font-weight:700; font-size:0.78rem; margin:8px 0 2px; padding-left:4px;">' +
                escapeHtml(sg.name) +
                '</div>'
              : '';
            return subHeader + '<div class="tx-list">' + sortedItems.map(renderGroceryItemRow).join('') + '</div>';
          })
          .join('');

        return (
          '<section class="neo-card" style="display:flex; flex-direction:column; gap:6px;">' +
          '<div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:4px; border-bottom:1px solid color-mix(in srgb, var(--shadow-dark) 22%, transparent);">' +
          '<strong style="font-size:0.9rem;">' + escapeHtml(rg.name) + '</strong>' +
          '<span class="meta-text tabular-nums">' +
          [...rg.subs.values()].reduce((acc, sg) => acc + sg.items.length, 0) + ' item' +
          '</span>' +
          '</div>' +
          subBlocks +
          '</section>'
        );
      })
      .join('');

    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Groceries', theme, true) +
      '<button type="button" class="neo-btn neo-btn-amber" data-add="grocery" style="width:100%;">+ Tambah Item</button>' +
      (groceries.length === 0
        ? '<section class="neo-card"><div class="meta-text">Daftar belanja masih kosong.</div></section>'
        : '<section class="neo-card" style="display:flex; justify-content:space-between; align-items:center;">' +
          '<span class="meta-text">Total Estimasi Daftar (' + groceries.length + ' item)</span>' +
          '<strong class="tabular-nums">' + formatRupiah(totalEstimasiAll) + '</strong>' +
          '</section>' +
          groupedHtml +
          '<section class="neo-card" style="display:flex; flex-direction:column; gap:10px;">' +
          '<div style="display:flex; justify-content:space-between;"><span class="meta-text">Total Struk Tercentang</span><strong class="tabular-nums">' + formatRupiah(totalChecked) + '</strong></div>' +
          '<select class="neo-input" data-role="checkout-akun" data-searchable="true" data-search-placeholder="Cari akun atau pemilik...">' +
          activeAccounts
            .map(
              (a) =>
                '<option value="' + escapeHtml(a.id_akun) + '" data-logo-name="' + escapeHtml(a.nama_akun) + '" data-logo-type="' + escapeHtml(a.jenis_akun) + '">' +
                escapeHtml(a.nama_akun) +
                (memberMap.has(a.id_anggota)
                  ? ' • ' + escapeHtml(memberMap.get(a.id_anggota))
                  : '') +
                '</option>'
            )
            .join('') +
          '</select>' +
          '<button type="button" class="neo-btn neo-btn-amber" data-role="checkout" ' + (checkedItems.length === 0 || activeAccounts.length === 0 ? 'disabled' : '') + '>Belanja (' + checkedItems.length + ')</button>' +
          '</section>') +
      '</div>';

    bindCommon();
    for (const cb of container.querySelectorAll('[data-check-id]')) {
      cb.addEventListener('change', async () => {
        await localUpdate('groceries', cb.dataset.checkId, { is_checked: cb.checked }, currentActorId);
        rerender();
      });
    }
    for (const inp of container.querySelectorAll('[data-aktual-id]')) {
      inp.addEventListener('change', async () => {
        await localUpdate('groceries', inp.dataset.aktualId, { nominal_aktual: parseRupiahInput(inp.value) }, currentActorId);
        rerender();
      });
    }
    for (const btn of container.querySelectorAll('[data-del-grocery]')) {
      btn.addEventListener('click', async () => {
        await localSoftDelete('groceries', btn.dataset.delGrocery, currentActorId);
        rerender();
      });
    }
    container.querySelector('[data-role="checkout"]')?.addEventListener('click', async () => {
      const idAkun = container.querySelector('[data-role="checkout-akun"]')?.value;
      if (!idAkun || checkedItems.length === 0) return;

      const mutationId = generateUUID();
      const todayYmd = toLocalYmd(new Date());
      const periode = findPeriodByDate(todayYmd, periods);
      const byCat = new Map();
      for (const item of checkedItems) {
        if (!byCat.has(item.id_kategori)) byCat.set(item.id_kategori, []);
        byCat.get(item.id_kategori).push(item);
      }

      for (const [idKat, list] of byCat.entries()) {
        const sum = list.reduce((acc, g) => acc + Number(g.nominal_aktual ?? g.estimasi_harga ?? 0), 0);
        await localInsert(
          'transaksi',
          {
            parent_id_transaksi: null,
            id_periode: periode?.id_periode ?? null,
            id_akun_asal: idAkun,
            id_akun_tujuan: null,
            id_kategori: idKat,
            id_anggota: currentActorId,
            tipe: 'Pengeluaran',
            nominal: sum,
            biaya_admin: 0,
            catatan: 'Groceries: ' + list.map((g) => g.nama_barang).join(', '),
            tanggal_transaksi: new Date().toISOString(),
            mutation_id: mutationId,
          },
          currentActorId
        );
      }

      for (const item of checkedItems) {
        if (item.is_rutin) {
          const lastActual = Number(item.nominal_aktual ?? 0);
          const nextEstimate = lastActual > 0 ? lastActual : Number(item.estimasi_harga ?? 0);
          await localUpdate(
            'groceries',
            item.id_item,
            { is_checked: false, estimasi_harga: nextEstimate, nominal_aktual: null },
            currentActorId
          );
        } else {
          await localSoftDelete('groceries', item.id_item, currentActorId);
        }
      }
      rerender();
    });
    return;
  }

  if (activeSection === 'links') {
    const isOffline = !navigator.onLine;
    container.innerHTML =
      '<div class="app-shell">' +
      headerHtml('Link Penting', theme, true) +
      '<button type="button" class="neo-btn neo-btn-amber" data-add="link" style="width:100%;">+ Tambah Link</button>' +
      (isOffline ? '<div class="conflict-banner"><span class="meta-text">Mode Offline — tautan butuh koneksi internet untuk dibuka.</span></div>' : '') +
      (links.length === 0
        ? '<section class="neo-card"><div class="meta-text">Belum ada tautan penting tersimpan.</div></section>'
        : '<div class="tx-list">' +
          [...links]
            .sort((a, b) => String(a.judul || '').localeCompare(String(b.judul || ''), 'id'))
            .map(
              (l) =>
                '<section class="neo-card" style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
                '<div class="tx-body">' +
                '<div class="tx-title" style="display:flex;align-items:center;gap:5px;">' +
                (l.is_private ? '<span style="color:var(--text-secondary);display:inline-flex;">' + uiIcon('lock', 13) + '</span>' : '') +
                escapeHtml(l.judul) +
                '</div>' +
                '<div class="meta-text">' + escapeHtml(l.kategori) + '</div>' +
                '</div>' +
                '<button type="button" class="neo-btn" data-copy-url="' + escapeHtml(l.url) + '">Salin</button>' +
                '</section>'
            )
            .join('') +
          '</div>') +
      '</div>';

    bindCommon();
    for (const btn of container.querySelectorAll('[data-copy-url]')) {
      btn.addEventListener('click', async () => {
        await navigator.clipboard.writeText(btn.dataset.copyUrl);
        btn.textContent = 'Disalin';
        setTimeout(() => (btn.textContent = 'Salin'), 1200);
      });
    }
    return;
  }

  // activeSection === 'sync'
  container.innerHTML =
    '<div class="app-shell">' +
    headerHtml('Akun, Sync & Konflik', theme, true) +
    '<section class="neo-card" style="display:flex; flex-direction:column; gap:12px;">' +
    (user
      ? '<div class="meta-text">Masuk sebagai: <strong>' + escapeHtml(user.email) + '</strong></div>' +
        '<div style="display:flex; gap:10px;">' +
        '<button type="button" class="neo-btn neo-btn-amber" data-role="sync-now" style="flex:1;">Sync Sekarang</button>' +
        '<button type="button" class="neo-btn" data-role="logout">Logout</button>' +
        '</div>'
      : '<form data-role="login-form" style="display:flex; flex-direction:column; gap:10px;">' +
        '<div class="meta-text">Login dengan akun Zirul / Syahla dari Supabase Auth:</div>' +
        '<input class="neo-input" type="email" name="email" placeholder="Email" required />' +
        '<input class="neo-input" type="password" name="password" placeholder="Password" required />' +
        '<button type="submit" class="neo-btn neo-btn-amber">Masuk &amp; Sync</button>' +
        '<div class="meta-text" data-role="auth-msg" style="color:var(--expense-text);"></div>' +
        '</form>') +
    '</section>' +
    '<section class="neo-card">' +
    '<div class="section-header" style="margin-top:0;"><span>Status Lokal</span><span class="meta-text tabular-nums">' + outboxCount + ' outbox</span></div>' +
    (pendingConflicts.length === 0
      ? '<div class="meta-text">Tidak ada konflik yang menunggu pilihan.</div>'
      : pendingConflicts
          .map(
            (c) =>
              '<div class="conflict-banner" style="margin-top:8px;">' +
              '<div><strong style="font-size:0.875rem;">' + escapeHtml(c.table_name) + '</strong></div>' +
              '<button type="button" class="neo-btn neo-btn-amber" data-conflict-id="' + c.id_conflict + '">Tinjau</button>' +
              '</div>'
          )
          .join('')) +
    '</section>' +
    '</div>';

  bindCommon();
  container.querySelector('[data-role="sync-now"]')?.addEventListener('click', () => {
    if (onManualSync) onManualSync();
  });
  container.querySelector('[data-role="logout"]')?.addEventListener('click', async () => {
    await signOut();
    if (onAuthChange) await onAuthChange();
    rerender();
  });
  container.querySelector('[data-role="login-form"]')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = container.querySelector('[data-role="auth-msg"]');
    const fd = new FormData(e.target);
    try {
      await signInWithEmail(String(fd.get('email')), String(fd.get('password')));
      if (onAuthChange) await onAuthChange();
      if (onManualSync) await onManualSync();
      rerender();
    } catch (err) {
      msgEl.textContent = err?.message || 'Login gagal.';
    }
  });
  for (const btn of container.querySelectorAll('[data-conflict-id]')) {
    btn.addEventListener('click', () => {
      const target = pendingConflicts.find((c) => c.id_conflict === btn.dataset.conflictId);
      if (target && onOpenConflict) onOpenConflict(target);
    });
  }
}