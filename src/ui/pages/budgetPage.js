import { getActiveRows } from '../../db/dexieClient.js';
import { localInsert, localUpdate } from '../../db/outboxQueue.js';
import { formatRupiah } from '../../domain/balanceCalculator.js';
import { classifyPeriods, calculatePeriodBudgetTree } from '../../domain/budgetEngine.js';
import { enhanceNeoControls, parseRupiahInput } from '../components/neoControls.js';
import { neoConfirm, showNeoToast } from '../components/neoFeedback.js';
import { uiIcon, getCategoryIconHtml } from '../components/icons.js';

let activeSubTab = 'aktif'; // 'aktif' | 'mendatang' | 'lewat'
let selectedPeriodId = null;
const expandedKatIds = new Set();
const expandedSubIds = new Set();
let hideBudgetPage = true;
const CHART_COLORS = [
  '#2E7D6B',
  '#F2B84B',
  '#E05A5A',
  '#4A90D9',
  '#8B6CE8',
  '#E67E22',
  '#27AE60',
  '#7F8C8D',
];

function buildPieChartHtml(title, items, totalVal, maskFn) {
  const nonZero = items
    .filter((i) => i.value > 0)
    .sort((a, b) => b.value - a.value);

  if (nonZero.length === 0 || totalVal <= 0) {
    return (
      '<div style="flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; gap:8px;">' +
      '<div style="font-size:0.8125rem; font-weight:700; text-align:center;">' + escapeHtml(title) + '</div>' +
      '<div style="width:110px; height:110px; border-radius:50%; background:var(--bg-surface); box-shadow:var(--neo-inset-sm); display:grid; place-items:center;">' +
      '<span class="meta-text" style="font-size:0.72rem;">Belum ada</span>' +
      '</div>' +
      '</div>'
    );
  }

  let accPct = 0;
  const stops = nonZero.map((it, idx) => {
    const color = CHART_COLORS[idx % CHART_COLORS.length];
    const pct = (it.value / totalVal) * 100;
    const start = accPct;
    accPct += pct;
    return color + ' ' + start.toFixed(1) + '% ' + accPct.toFixed(1) + '%';
  });

  const legend = nonZero
    .slice(0, 5)
    .map((it, idx) => {
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      const pct = Math.round((it.value / totalVal) * 100);
      return (
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:0.72rem; width:100%;">' +
        '<span style="display:inline-flex; align-items:center; gap:5px; min-width:0;">' +
        '<span style="width:8px; height:8px; border-radius:50%; flex-shrink:0; background:' + color + ';"></span>' +
        '<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml(it.label) + '</span>' +
        '</span>' +
        '<strong class="tabular-nums" style="flex-shrink:0;">' + pct + '%</strong>' +
        '</div>'
      );
    })
    .join('');

  return (
    '<div style="flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; gap:10px;">' +
    '<div style="font-size:0.8125rem; font-weight:700; text-align:center;">' + escapeHtml(title) + '</div>' +
    '<div style="width:124px; height:124px; border-radius:50%; background:conic-gradient(' + stops.join(', ') + '); box-shadow:var(--neo-raised-sm); display:grid; place-items:center;">' +
    '<div style="width:84px; height:84px; border-radius:50%; background:var(--bg-surface); box-shadow:var(--neo-inset-sm); display:grid; place-items:center; padding:4px; text-align:center;">' +
    '<strong class="tabular-nums" style="font-size:0.62rem; line-height:1.1; white-space:nowrap;">' + maskFn(formatRupiah(totalVal)) + '</strong>' +
    '</div>' +
    '</div>' +
    '<div style="display:flex; flex-direction:column; gap:4px; width:100%;">' + legend + '</div>' +
    '</div>'
  );
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatInputIdr(value) {
  const num = Math.max(0, Math.round(Number(value || 0)));
  if (!num) return '0';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function renderBillItemsHtml(items = [], emptyText = '') {
  if (!items || items.length === 0) {
    return emptyText
      ? '<div class="meta-text" style="padding:4px 0 2px 10px; font-style:italic;">' +
        escapeHtml(emptyText) +
        '</div>'
      : '';
  }
  return items
    .map((item) => {
      const badge = item.is_ditunda
        ? '<span class="meta-text" style="color:var(--brand-amber);">Ditunda</span>'
        : item.is_paid
        ? '<span class="meta-text amount-income">Lunas</span>'
        : '<span class="meta-text amount-expense">Belum</span>';

      return (
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:6px 0 6px 12px; border-left:2px solid var(--shadow-dark);">' +
        '<div>' +
        '<div style="font-size:0.8125rem; font-weight:600;">' + escapeHtml(item.nama_tagihan) + '</div>' +
        '<div class="meta-text">' + escapeHtml(item.tipe) + ' • ' + badge + '</div>' +
        '</div>' +
        '<strong class="tabular-nums" style="font-size:0.8125rem;">' + formatRupiah(item.nominal_efektif) + '</strong>' +
        '</div>'
      );
    })
    .join('');
}

function openEditBudgetModal({
  title,
  periodName,
  currentNominal = 0,
  onSave,
}) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Ubah Nominal Budget">' +
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<div>' +
    '<h2 class="page-title" style="font-size:1.0625rem;">Ubah Input Budget</h2>' +
    '<div class="meta-text">' + escapeHtml(title) + ' • ' + escapeHtml(periodName) + '</div>' +
    '</div>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' + uiIcon('x', 16) + '</button>' +
    '</div>' +
    '<form data-role="edit-budget-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
    '<label style="display:flex; flex-direction:column; gap:6px;">' +
    '<span class="meta-text">Nominal Input Manual (Rp)</span>' +
    '<input class="neo-input tabular-nums" type="text" inputmode="numeric" data-currency="idr" name="nominal_budget_input" value="' +
    escapeHtml(formatInputIdr(currentNominal)) +
    '" placeholder="0" />' +
    '</label>' +
    '<div class="neo-feedback is-error" data-role="error" style="display:none;"></div>' +
    '<div style="display:flex; gap:10px;">' +
    '<button type="button" class="neo-btn" data-role="close" style="flex:1;">Batal</button>' +
    '<button type="submit" class="neo-btn neo-btn-amber" style="flex:1;">Simpan</button>' +
    '</div>' +
    '</form>' +
    '</div>';

  document.body.appendChild(backdrop);
  enhanceNeoControls(backdrop);

  const form = backdrop.querySelector('[data-role="edit-budget-form"]');
  const errEl = backdrop.querySelector('[data-role="error"]');
  const input = form.querySelector('[name="nominal_budget_input"]');
  const close = () => backdrop.remove();

  for (const btn of backdrop.querySelectorAll('[data-role="close"]')) {
    btn.addEventListener('click', close);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.style.display = 'none';
    errEl.textContent = '';

    const raw = String(input?.value || '').trim();
    const nominal = raw === '' ? 0 : parseRupiahInput(raw);
    if (!Number.isFinite(nominal) || nominal < 0) {
      errEl.textContent = 'Nominal budget tidak boleh negatif.';
      errEl.style.display = 'flex';
      return;
    }

    try {
      await onSave(nominal);
      close();
    } catch (err) {
      errEl.textContent = err?.message || 'Gagal menyimpan nominal budget.';
      errEl.style.display = 'flex';
    }
  });

  input?.focus();
}

export async function renderBudgetPage(
  container,
  { currentActorId = null, theme = 'light', onToggleTheme, onAfterMutate } = {}
) {
  const [
    members,
    periods,
    categories,
    budgetInputs,
    bills,
    billDetails,
    transactions,
    incomeEstimates,
    maintenanceAgendas,
  ] = await Promise.all([
    getActiveRows('anggota_keluarga'),
    getActiveRows('periode_budget'),
    getActiveRows('kategori'),
    getActiveRows('budget_bulanan'),
    getActiveRows('tagihan_cicilan'),
    getActiveRows('detail_tagihan_periode'),
    getActiveRows('transaksi'),
    getActiveRows('estimasi_pemasukkan'),
    getActiveRows('agenda_maintenance'),
  ]);

  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const catOwnerMap = new Map(categories.map((c) => [c.id_kategori, c.pemilik_tagihan]));

  const { aktif, mendatang, lewat } = classifyPeriods(periods);
  const pool =
    activeSubTab === 'aktif'
      ? aktif
        ? [aktif]
        : []
      : activeSubTab === 'mendatang'
      ? mendatang
      : lewat;

  let activePeriode = pool.find((p) => p.id_periode === selectedPeriodId) || pool[0] || null;
  if (activePeriode) selectedPeriodId = activePeriode.id_periode;

  const canEditBudget = Boolean(
    activePeriode && !activePeriode.is_closed && (activeSubTab === 'aktif' || activeSubTab === 'mendatang')
  );

  const budgetInputMap = new Map();
  if (activePeriode) {
    for (const row of budgetInputs) {
      if (row.id_periode === activePeriode.id_periode) {
        budgetInputMap.set(row.id_kategori_utama, row);
      }
    }
  }

  const summary = calculatePeriodBudgetTree({
    periode: activePeriode,
    categories,
    budgetInputs,
    bills,
    billDetails,
    transactions,
    incomeEstimates,
    maintenanceAgendas,
  });

  const subTabsHtml = [
    { id: 'aktif', label: 'Aktif' },
    { id: 'mendatang', label: 'Mendatang' },
    { id: 'lewat', label: 'Lewat' },
  ]
    .map(
      (st) =>
        '<button type="button" class="neo-chip ' +
        (activeSubTab === st.id ? 'active' : '') +
        '" data-subtab="' + st.id + '" style="flex:1; justify-content:center;">' +
        st.label +
        '</button>'
    )
    .join('');

  const periodPickerHtml =
    pool.length > 1
      ? '<select class="neo-input" data-role="period-select">' +
        pool
          .map(
            (p) =>
              '<option value="' + p.id_periode + '" ' +
              (activePeriode?.id_periode === p.id_periode ? 'selected' : '') +
              '>' + escapeHtml(p.nama_periode) + '</option>'
          )
          .join('') +
        '</select>'
      : '';

  const maskVal = (text) => (hideBudgetPage ? 'Rp •••••••' : text);
  const budgetPieHtml = buildPieChartHtml(
    'Pembagian Total Budget',
    summary.kategoriTree.map((k) => ({ label: k.nama_kategori, value: Number(k.total_budget || 0) })),
    Number(summary.grandTotalBudget || 0),
    maskVal
  );
  const realPieHtml = buildPieChartHtml(
    'Realisasi Terpakai',
    summary.kategoriTree.map((k) => ({ label: k.nama_kategori, value: Number(k.realisasi || 0) })),
    Number(summary.totalRealisasi || 0),
    maskVal
  );
  
  const rerender = () =>
    renderBudgetPage(container, { currentActorId, theme, onToggleTheme, onAfterMutate });

  const treeHtml =
    summary.kategoriTree.length === 0
      ? '<section class="neo-card"><div class="meta-text">Belum ada kategori pengeluaran/cicilan atau periode budget.</div></section>'
      : summary.kategoriTree
          .map((kat) => {
            const pct =
              kat.total_budget > 0
                ? Math.min(100, Math.round((kat.realisasi / kat.total_budget) * 100))
                : 0;
            const katOpen = expandedKatIds.has(kat.id_kategori);
            const katInputRow = budgetInputMap.get(kat.id_kategori);
            const katManual = Number(katInputRow?.nominal_budget_input || 0);
            const hasSub = kat.sub_kategori.length > 0;
            const hasDirectBills = kat.tagihan_items && kat.tagihan_items.length > 0;

            const subsHtml = [...kat.sub_kategori]
              .sort((a, b) => (a.nama_kategori || '').localeCompare(b.nama_kategori || '', 'id'))
              .map((sub) => {
                const subOpen = expandedSubIds.has(sub.id_kategori);
                const ownerId = sub.pemilik_tagihan ?? catOwnerMap.get(sub.id_kategori);
                const ownerLabel =
                  ownerId && memberMap.has(ownerId)
                    ? ' • ' + escapeHtml(memberMap.get(ownerId))
                    : '';
                const subInputRow = budgetInputMap.get(sub.id_kategori);
                const subManual = Number(subInputRow?.nominal_budget_input || 0);
                const billCount = sub.tagihan_items ? sub.tagihan_items.length : 0;

                return (
                  '<div class="neo-accordion-card ' + (subOpen ? 'is-expanded' : '') + '" style="box-shadow:var(--neo-inset-sm);">' +
                  '<div class="neo-accordion-header" data-toggle-sub="' + escapeHtml(sub.id_kategori) + '" style="display:flex; flex-direction:row; justify-content:space-between; align-items:center; gap:8px; padding:10px 12px; cursor:pointer;">' +
                  '<div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1;">' +
                  getCategoryIconHtml(sub.nama_kategori, kat.tipe, 28) +
                  '<div style="min-width:0;">' +
                  '<div style="font-size:0.875rem; font-weight:600; display:flex; align-items:center; gap:4px;">' +
                  '<span>' + escapeHtml(sub.nama_kategori) + ownerLabel + '</span>' +
                  '<span class="meta-text" style="display:inline-flex;">' +
                  uiIcon(subOpen ? 'chevronDown' : 'chevronRight', 13) +
                  '</span>' +
                  '</div>' +
                  '<div class="meta-text tabular-nums">Terpakai ' + formatRupiah(sub.realisasi) + ' • ' + billCount + ' tagihan</div>' +
                  (subManual > 0
                    ? '<div class="meta-text tabular-nums" style="color:var(--text-primary); font-weight:600; background:var(--bg-surface); box-shadow:var(--neo-raised-sm); padding:2px 8px; border-radius:8px; display:inline-block; margin-top:4px;">Input manual:' + formatRupiah(subManual) + '</div>'
                    : '') +
                  '</div>' +
                  '</div>' +
                  '<div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">' +
                  '<div style="text-align:right;">' +
                  '<strong class="tabular-nums" style="font-size:0.875rem;">' + formatRupiah(sub.total_budget) + '</strong>' +
                  '<div class="meta-text tabular-nums ' + (sub.sisa < 0 ? 'amount-expense' : 'amount-income') + '">Sisa ' + formatRupiah(sub.sisa) + '</div>' +
                  '</div>' +
                  (canEditBudget
                    ? '<button type="button" class="neo-btn-icon" style="width:32px; height:32px;" data-edit-budget="' + escapeHtml(sub.id_kategori) + '" data-edit-name="' + escapeHtml(sub.nama_kategori + ownerLabel) + '" aria-label="Ubah Input Budget">' + uiIcon('edit', 14) + '</button>'
                    : '') +
                  '</div>' +
                  '</div>' +
                  (subOpen
                    ? '<div class="neo-accordion-body" style="padding:8px 12px 10px;">' +
                      renderBillItemsHtml(sub.tagihan_items, 'Tidak ada tagihan atau cicilan terkait pada sub kategori ini.') +
                      '</div>'
                    : '') +
                  '</div>'
                );
              })
              .join('');

            const katBodyHtml =
              !hasSub && !hasDirectBills
                ? '<div class="meta-text" style="font-style:italic; padding:2px 0;">Tidak ada sub kategori atau tagihan terkait.</div>'
                : (hasDirectBills ? renderBillItemsHtml(kat.tagihan_items) : '') +
                  (hasSub
                    ? subsHtml
                    : '<div class="meta-text" style="font-style:italic; padding:2px 0;">Tidak ada sub kategori pada kategori ini.</div>');

            return (
              '<section class="neo-accordion-card ' + (katOpen ? 'is-expanded' : '') + '">' +
              '<div class="neo-accordion-header" data-toggle-kat="' + escapeHtml(kat.id_kategori) + '" style="display:flex; flex-direction:column; gap:8px; padding:14px 16px; cursor:pointer;">' +
              '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
              '<div style="display:flex; align-items:center; gap:10px; min-width:0; flex:1;">' +
              getCategoryIconHtml(kat.nama_kategori, kat.tipe, 34) +
              '<div style="min-width:0;">' +
              '<div style="display:flex; align-items:center; gap:4px;">' +
              '<strong style="font-size:0.9375rem;">' + escapeHtml(kat.nama_kategori) + '</strong>' +
              '<span class="meta-text" style="display:inline-flex;">' +
              uiIcon(katOpen ? 'chevronDown' : 'chevronRight', 14) +
              '</span>' +
              '</div>' +
              '<div class="meta-text">' + escapeHtml(kat.tipe) + ' • ' + kat.sub_kategori.length + ' sub</div>' +
              (katManual > 0
                ? '<div class="meta-text tabular-nums" style="color:var(--text-primary); font-weight:600; background:var(--bg-surface); box-shadow:var(--neo-raised-sm); padding:2px 8px; border-radius:8px; display:inline-block; margin-top:4px;">Input manual:' + formatRupiah(katManual) + '</div>'
                : '') +
              '</div>' +
              '</div>' +
              '<div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">' +
              '<div style="text-align:right;">' +
              '<strong class="tabular-nums">' + formatRupiah(kat.total_budget) + '</strong>' +
              '<div class="meta-text tabular-nums ' + (kat.sisa < 0 ? 'amount-expense' : 'amount-income') + '">Sisa ' + formatRupiah(kat.sisa) + '</div>' +
              '</div>' +
              (canEditBudget
                ? '<button type="button" class="neo-btn-icon" style="width:34px; height:34px;" data-edit-budget="' + escapeHtml(kat.id_kategori) + '" data-edit-name="' + escapeHtml(kat.nama_kategori) + '" aria-label="Ubah Input Budget">' + uiIcon('edit', 15) + '</button>'
                : '') +
              '</div>' +
              '</div>' +
              '<div class="neo-progress-track"><div class="neo-progress-fill ' + (kat.sisa < 0 ? 'is-danger' : '') + '" style="width:' + pct + '%"></div></div>' +
              '</div>' +
              (katOpen
                ? '<div class="neo-accordion-body" style="display:flex; flex-direction:column; gap:10px; padding:12px 14px 14px;">' +
                  katBodyHtml +
                  '</div>'
                : '') +
              '</section>'
            );
          })
          .join('');

  container.innerHTML =
    '<div class="app-shell">' +
    '<header class="page-header">' +
    '<div>' +
    '<h1 class="page-title">Budget</h1>' +
    '<div class="meta-text" style="display:flex;align-items:center;gap:4px;">' +
    escapeHtml(activePeriode?.nama_periode || 'Tidak ada periode') +
    (activePeriode?.is_closed ? ' • Tutup Buku ' + uiIcon('lock', 13) : '') +
    '</div>' +
    '</div>' +
    '<div style="display:flex; align-items:center; gap:8px;">' +
    '<button type="button" class="neo-btn-icon ' + (hideBudgetPage ? 'is-active' : '') + '" data-role="toggle-budget-page-eye" aria-label="Sembunyikan Nominal">' +
    uiIcon(hideBudgetPage ? 'eyeOff' : 'eye', 18) +
    '</button>' +
    '<button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">' +
    '<span class="theme-switch-thumb">' + uiIcon(theme === 'dark' ? 'moon' : 'sun', 14) + '</span>' +
    '</button>' +
    '</div>' +
    '</header>' +
    '<div style="display:flex; gap:10px;">' + subTabsHtml + '</div>' +
    periodPickerHtml +
    (activePeriode
      ? (() => {
          const est = Number(summary.totalEstimasiPemasukkan || 0);
          const bud = Number(summary.grandTotalBudget || 0);
          const real = Number(summary.totalRealisasi || 0);
          const maxBar = Math.max(1, est, bud, real);
          const pctBar = (v) => Math.min(100, Math.round((v / maxBar) * 100));
          const realOver = bud > 0 && real > bud;
          return (
            '<section class="neo-card" style="display:flex; flex-direction:column; gap:12px;">' +
            '<div style="display:flex; flex-direction:column; gap:4px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center;">' +
            '<span class="meta-text">Estimasi Pemasukkan</span>' +
            '<strong class="tabular-nums amount-income">' + maskVal(formatRupiah(est)) + '</strong>' +
            '</div>' +
            '<div class="neo-progress-track"><div class="neo-progress-fill" style="width:' + pctBar(est) + '%; background:var(--income-text);"></div></div>' +
            '</div>' +
            '<div style="display:flex; flex-direction:column; gap:4px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center;">' +
            '<span class="meta-text">Grand Total Budget</span>' +
            '<strong class="tabular-nums">' + maskVal(formatRupiah(bud)) + '</strong>' +
            '</div>' +
            '<div class="neo-progress-track"><div class="neo-progress-fill" style="width:' + pctBar(bud) + '%; background:var(--brand-amber);"></div></div>' +
            '</div>' +
            '<div style="display:flex; flex-direction:column; gap:4px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center;">' +
            '<span class="meta-text">Realisasi Terpakai</span>' +
            '<strong class="tabular-nums ' + (realOver ? 'amount-expense' : '') + '">' + maskVal(formatRupiah(real)) + '</strong>' +
            '</div>' +
            '<div class="neo-progress-track"><div class="neo-progress-fill" style="width:' + pctBar(real) + '%; background:' + (realOver ? 'var(--expense-text)' : 'var(--brand-forest)') + ';"></div></div>' +
            '</div>' +
            '<div style="display:flex; justify-content:space-between; align-items:center; padding-top:8px; border-top:1px solid var(--shadow-dark);">' +
            '<span class="meta-text">Saldo Bebas</span>' +
            '<strong class="tabular-nums ' + (summary.selisihEstimasi < 0 ? 'amount-expense' : 'amount-income') + '">' + maskVal(formatRupiah(summary.selisihEstimasi)) + '</strong>' +
            '</div>' +
            (activePeriode.is_closed
              ? '<button type="button" class="neo-btn" data-role="toggle-close">Buka Kembali Periode</button>'
              : new Date() > new Date(activePeriode.tgl_selesai)
              ? '<button type="button" class="neo-btn neo-btn-amber" data-role="hold-close-period" style="position:relative; overflow:hidden;">' +
                '<span data-role="hold-close-fill" style="position:absolute; left:0; top:0; bottom:0; width:0%; background:rgba(24,32,29,0.22); pointer-events:none;"></span>' +
                '<span style="position:relative; z-index:1;">Tahan untuk Tutup Buku</span>' +
                '</button>'
              : '<div class="meta-text" style="text-align:center;">Periode masih berjalan — Tutup Buku aktif setelah periode berakhir.</div>') +
            '</section>'
          );
        })()
      : '') +
    (activePeriode
      ? '<section class="neo-card" style="display:flex; gap:14px; align-items:flex-start;">' +
        budgetPieHtml +
        '<div style="width:1px; align-self:stretch; background:color-mix(in srgb, var(--shadow-dark) 45%, transparent);"></div>' +
        realPieHtml +
        '</section>'
      : '') +
    treeHtml +
    '</div>';

  container.querySelector('[data-role="toggle-budget-page-eye"]')?.addEventListener('click', () => {
    hideBudgetPage = !hideBudgetPage;
    rerender();
  });
  
  container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
    if (onToggleTheme) onToggleTheme();
  });

  for (const btn of container.querySelectorAll('[data-subtab]')) {
    btn.addEventListener('click', () => {
      activeSubTab = btn.dataset.subtab;
      selectedPeriodId = null;
      rerender();
    });
  }

  container.querySelector('[data-role="period-select"]')?.addEventListener('change', (e) => {
    selectedPeriodId = e.target.value;
    rerender();
  });

  for (const btn of container.querySelectorAll('[data-edit-budget]')) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!activePeriode || !canEditBudget) return;
      const idKat = btn.dataset.editBudget;
      const label = btn.dataset.editName || 'Kategori';
      const existing = budgetInputMap.get(idKat);
      openEditBudgetModal({
        title: label,
        periodName: activePeriode.nama_periode,
        currentNominal: Number(existing?.nominal_budget_input || 0),
        onSave: async (nominal) => {
          if (existing) {
            await localUpdate('budget_bulanan', existing.id_budget, { nominal_budget_input: nominal }, currentActorId);
          } else {
            await localInsert(
              'budget_bulanan',
              {
                id_periode: activePeriode.id_periode,
                id_kategori_utama: idKat,
                nominal_budget_input: nominal,
              },
              currentActorId
            );
          }
          showNeoToast('Nominal budget "' + label + '" disimpan.', { type: 'success' });
          if (onAfterMutate) await onAfterMutate();
          rerender();
        },
      });
    });
  }

  for (const el of container.querySelectorAll('[data-toggle-kat]')) {
    el.addEventListener('click', () => {
      const id = el.dataset.toggleKat;
      if (expandedKatIds.has(id)) expandedKatIds.delete(id);
      else expandedKatIds.add(id);
      rerender();
    });
  }

  for (const el of container.querySelectorAll('[data-toggle-sub]')) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.dataset.toggleSub;
      if (expandedSubIds.has(id)) expandedSubIds.delete(id);
      else expandedSubIds.add(id);
      rerender();
    });
  }

  const holdCloseBtn = container.querySelector('[data-role="hold-close-period"]');
  const holdCloseFill = container.querySelector('[data-role="hold-close-fill"]');
  if (holdCloseBtn) {
    let closeTimer = null;
    const startHoldClose = () => {
      if (holdCloseFill) {
        holdCloseFill.style.transition = 'width 1s linear';
        holdCloseFill.style.width = '100%';
      }
      closeTimer = setTimeout(async () => {
        if (!activePeriode) return;
        await localUpdate(
          'periode_budget',
          activePeriode.id_periode,
          { is_closed: true, closed_at: new Date().toISOString() },
          currentActorId
        );
        showNeoToast('Periode "' + activePeriode.nama_periode + '" berhasil dikunci (Tutup Buku).', {
          type: 'success',
        });
        if (onAfterMutate) await onAfterMutate();
        rerender();
      }, 1000);
    };
    const cancelHoldClose = () => {
      if (closeTimer) {
        clearTimeout(closeTimer);
        closeTimer = null;
      }
      if (holdCloseFill) {
        holdCloseFill.style.transition = 'width 0.15s ease';
        holdCloseFill.style.width = '0%';
      }
    };
    holdCloseBtn.addEventListener('pointerdown', startHoldClose);
    holdCloseBtn.addEventListener('pointerup', cancelHoldClose);
    holdCloseBtn.addEventListener('pointerleave', cancelHoldClose);
    holdCloseBtn.addEventListener('pointercancel', cancelHoldClose);
  }

  container.querySelector('[data-role="toggle-close"]')?.addEventListener('click', async () => {
    if (!activePeriode) return;
    const nextClosed = !activePeriode.is_closed;
    const msg = nextClosed
      ? 'Tutup Buku periode "' + activePeriode.nama_periode + '"? Semua mutasi di periode ini akan dikunci.'
      : 'Buka kembali periode "' + activePeriode.nama_periode + '"?';
    const ok = await neoConfirm({
      title: nextClosed ? 'Tutup Buku Periode' : 'Buka Periode',
      message: msg,
      confirmLabel: nextClosed ? 'Tutup Buku' : 'Buka Kembali',
      cancelLabel: 'Batal',
    });
    if (!ok) return;

    await localUpdate(
      'periode_budget',
      activePeriode.id_periode,
      { is_closed: nextClosed, closed_at: nextClosed ? new Date().toISOString() : null },
      currentActorId
    );

    showNeoToast(
      nextClosed ? 'Periode berhasil dikunci (Tutup Buku).' : 'Periode berhasil dibuka kembali.',
      { type: 'success' }
    );
    if (onAfterMutate) await onAfterMutate();
    rerender();
  });

  enhanceNeoControls(container);
}