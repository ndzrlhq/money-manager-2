import { getActiveRows } from '../../db/dexieClient.js';
import { getOutboxCount, localInsert, localUpdate } from '../../db/outboxQueue.js';
import { getPendingConflicts } from '../../db/conflictResolver.js';
import {
  formatRupiah,
  calculateAccountBalances,
  groupBalances,
  calculateCashflowSummary,
} from '../../domain/balanceCalculator.js';
import {
  classifyPeriods,
  calculatePeriodBudgetTree,
  toLocalYmd,
  isDateInClosedPeriod,
} from '../../domain/budgetEngine.js';
import { getUpcomingBills } from '../../domain/scheduleEngine.js';
import { calculateMonthlyHeatmap } from '../../domain/heatmapCalculator.js';
import {
  createEmptyFilterState,
  isFilterAll,
  toggleFilterChip,
} from '../../domain/filterEngine.js';
import { enhanceNeoControls, parseRupiahInput } from '../components/neoControls.js';
import { showNeoToast } from '../components/neoFeedback.js';
import { uiIcon, getAccountLogoHtml, getCategoryIconHtml } from '../components/icons.js';
import { openAddAkunModal } from '../components/masterCrudModals.js';

const ACCOUNT_TYPES = ['Rekening', 'Tunai', 'E-Wallet', 'Lainnya'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const HIDE_BALANCE_KEY = 'mm2_hide_balance';
const HIDE_BUDGET_KEY = 'mm2_hide_budget';

let filterState = createEmptyFilterState();
let selectedBudgetCategoryId = 'all';

let hideBalance = true;
let hideBudget = true;
let budgetSearchQuery = '';
let accountSearchQuery = '';
let heatmapIncludeBills = false;

let showSaldoDetail = false;
let showBudgetDetail = false;
let showScheduleDetail = false;
let showCalDetail = false;
let showLedPanel = false;

export function resetBerandaPrivacy() {
  hideBalance = true;
  hideBudget = true;
  showCalDetail = false;
}

let expandedBudgetCatIds = new Set();
let expandedBudgetSubIds = new Set();
let scheduleTypeFilter = 'Semua'; // 'Semua' | 'Jatuh Tempo' | 'Jadwal Maintenance'
let scheduleRangeFilter = '7d'; // '7d' | '30d'
let selectedCalDate = toLocalYmd(new Date());
let calDetailFilter = 'Semua'; // 'Semua' | 'Transaksi' | 'Jadwal Maintenance' | 'Jatuh Tempo'

let clockIntervalId = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getClockParts(now = new Date()) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const weekday = now.toLocaleDateString('id-ID', { weekday: 'long' });
  const day = now.getDate();
  const month = now.toLocaleDateString('id-ID', { month: 'long' });
  const year = now.getFullYear();
  return {
    timeStr: `${hh}:${mm}`,
    dateStr: `${weekday}, ${day} ${month} ${year}`,
  };
}

function addDaysYmd(baseYmd, days) {
  const [y, m, d] = baseYmd.split('-').map(Number);
  return toLocalYmd(new Date(y, m - 1, d + days));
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

function formatAccountWithOwner(account, memberMap) {
  if (!account) return '';
  const owner = memberMap.get(account.id_anggota);
  return owner ? `${account.nama_akun} • ${owner}` : account.nama_akun;
}

function getRichTxInfo(tx, accountMap, categoryMap, memberMap) {
  const cat = categoryMap.get(tx.id_kategori);
  const parentCat = cat?.parent_id ? categoryMap.get(cat.parent_id) : null;
  const kat = cat?.nama_kategori || 'Tanpa Kategori';
  const katDisplay = parentCat ? `${parentCat.nama_kategori} • ${kat}` : kat;

  const asalAcc = accountMap.get(tx.id_akun_asal);
  const tujuanAcc = accountMap.get(tx.id_akun_tujuan);
  const asalStr = formatAccountWithOwner(asalAcc, memberMap);
  const tujuanStr = formatAccountWithOwner(tujuanAcc, memberMap);

  let akunDisplay = asalStr || tujuanStr || '-';
  if (tx.tipe === 'Transfer' && asalStr && tujuanStr) {
    akunDisplay = `${asalStr} → ${tujuanStr}`;
  }

  return {
    kat,
    katDisplay,
    akunDisplay,
    tempat: tx.tempat || '',
    catatan: tx.catatan || '',
  };
}

function formatDateTimeShort(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const datePart = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
}

function filterAccountsForDetail(accountsWithBalance, state) {
  if (isFilterAll(state)) return accountsWithBalance;
  return accountsWithBalance.filter((akun) => {
    const ownerMatch = state.owners.size === 0 || state.owners.has(akun.id_anggota);
    const typeMatch = state.accountTypes.size === 0 || state.accountTypes.has(akun.jenis_akun);
    return ownerMatch && typeMatch;
  });
}

function renderBillItemsMini(items = []) {
  if (!items || items.length === 0) return '';
  return items
    .map((item) => {
      const badge = item.is_ditunda
        ? '<span class="meta-text" style="color:var(--brand-amber);">Ditunda</span>'
        : item.is_paid
        ? '<span class="meta-text amount-income">Lunas</span>'
        : '<span class="meta-text amount-expense">Belum</span>';
      return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:4px 0 4px 10px; border-left:2px solid var(--shadow-dark);">
          <div style="min-width:0;">
            <div style="font-size:0.8rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(item.nama_tagihan)}</div>
            ${badge}
          </div>
          <span class="meta-text tabular-nums" style="flex-shrink:0;">${formatRupiah(item.nominal_efektif)}</span>
        </div>
      `;
    })
    .join('');
}

export async function renderBerandaPage(
  container,
  {
    currentActorId = null,
    theme = 'light',
    onToggleTheme,
    onManualSync,
    onOpenConflict,
    onOpenTx,
    onQuickAddDate,
    onOpenAccount,
    isSyncing = false,
    onOpenAccountSettings,
  } = {}
) {
  const [
    members,
    accounts,
    categories,
    periods,
    budgetInputs,
    bills,
    billDetails,
    transactions,
    incomeEstimates,
    maintenanceAgendas,
    outboxCount,
    pendingConflicts,
  ] = await Promise.all([
    getActiveRows('anggota_keluarga'),
    getActiveRows('akun_keuangan'),
    getActiveRows('kategori'),
    getActiveRows('periode_budget'),
    getActiveRows('budget_bulanan'),
    getActiveRows('tagihan_cicilan'),
    getActiveRows('detail_tagihan_periode'),
    getActiveRows('transaksi'),
    getActiveRows('estimasi_pemasukkan'),
    getActiveRows('agenda_maintenance'),
    getOutboxCount(),
    getPendingConflicts(),
  ]);

  const maskIfHidden = (text) => (hideBalance ? 'Rp •••••••' : text);
  const maskBudgetIfHidden = (text) => (hideBudget ? 'Rp •••••••' : text);

  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const accountMap = new Map(accounts.map((a) => [a.id_akun, a]));
  const categoryMap = new Map(categories.map((c) => [c.id_kategori, c]));

  // 1. Saldo Aktif & Akun Keuangan
  const accountsWithBalance = calculateAccountBalances(accounts, transactions, { currentActorId });
  const groupedAll = groupBalances(accountsWithBalance);
  const totalSaldoAktif = groupedAll.totalSaldoAktif;
  const allSortedAccounts = [
    ...groupedAll.aktifAccounts,
    ...groupedAll.tabunganAccounts,
    ...groupedAll.kartuKreditAccounts,
  ];
  const detailAccounts = allSortedAccounts.filter((a) => {
    const ownerOk =
      filterState.owners.size === 0 || filterState.owners.has(a.id_anggota);
    const typeOk =
      filterState.accountTypes.size === 0 ||
      filterState.accountTypes.has(a.jenis_akun) ||
      (filterState.accountTypes.has('Lainnya') &&
        (a.jenis_akun === 'Tabungan' || a.jenis_akun === 'Kartu Kredit'));
    const aq = accountSearchQuery.trim().toLowerCase();
    const searchOk =
      !aq ||
      (a.nama_akun || '').toLowerCase().includes(aq) ||
      (a.jenis_akun || '').toLowerCase().includes(aq) ||
      (memberMap.get(a.id_anggota) || '').toLowerCase().includes(aq);
    return ownerOk && typeOk && searchOk;
  });

  const { aktif: activePeriode } = classifyPeriods(periods);
  const txInActivePeriod = activePeriode
    ? transactions.filter((tx) => tx.id_periode === activePeriode.id_periode)
    : transactions;
  const cashflow = calculateCashflowSummary(txInActivePeriod);

  // 2. Budget Periode Aktif + Saldo Bebas
  const budgetSummary = calculatePeriodBudgetTree({
    periode: activePeriode,
    categories,
    budgetInputs,
    bills,
    billDetails,
    transactions,
    incomeEstimates,
    maintenanceAgendas,
  });
  const saldoBebas = totalSaldoAktif - budgetSummary.sisaBudget;
  const budgetPctAll =
    budgetSummary.grandTotalBudget > 0
      ? Math.min(100, Math.round((budgetSummary.totalRealisasi / budgetSummary.grandTotalBudget) * 100))
      : 0;

  const bq = budgetSearchQuery.trim().toLowerCase();
  const displayedBudgetTree = !bq
    ? budgetSummary.kategoriTree
    : budgetSummary.kategoriTree.filter((k) => {
        if (k.nama_kategori.toLowerCase().includes(bq)) return true;
        return (k.sub_kategori || []).some((s) => s.nama_kategori.toLowerCase().includes(bq));
      });

  // 3. Transaksi Terakhir (3 terbaru)
  const sortedTransactions = [...transactions].sort((a, b) =>
    (b.tanggal_transaksi || '').localeCompare(a.tanggal_transaksi || '')
  );
  const recentTx = sortedTransactions.slice(0, 3);

  // 4. Jadwal Terdekat
  const todayYmd = toLocalYmd(new Date());
  const plus7Ymd = addDaysYmd(todayYmd, 7);
  const plus30Ymd = addDaysYmd(todayYmd, 30);

  const upcomingBillsAll = getUpcomingBills(bills, billDetails, {
    todayYmd,
    activePeriodeId: null,
  });

  const allSchedules = [
    ...upcomingBillsAll.map((b) => ({
      kind: 'Jatuh Tempo',
      id: b.id_detail_tagihan,
      title: b.nama_tagihan,
      dateYmd: toLocalYmd(b.tgl_jatuh_tempo),
      nominal: Number(b.nominal || 0),
      meta: b.status,
    })),
    ...maintenanceAgendas
      .filter((m) => !m.is_completed)
      .map((m) => ({
        kind: 'Jadwal Maintenance',
        id: m.id_agenda,
        title: m.judul,
        dateYmd: toLocalYmd(m.tgl_jatuh_tempo),
        nominal: Number(m.estimasi_biaya || 0),
        meta: m.kategori_aset || 'Maintenance',
      })),
  ]
    .filter((item) => item.dateYmd)
    .sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));

  const nearest7Days = allSchedules.filter((s) => s.dateYmd <= plus7Ymd);
  const nearest3Preview = nearest7Days.slice(0, 3);

  const rangeLimitYmd = scheduleRangeFilter === '30d' ? plus30Ymd : plus7Ymd;
  const filteredSchedulesDetail = allSchedules.filter((s) => {
    if (s.dateYmd > rangeLimitYmd) return false;
    if (scheduleTypeFilter !== 'Semua' && s.kind !== scheduleTypeFilter) return false;
    return true;
  });

  // 5. Kalender Terpadu
  const now = new Date();
  const calYear = now.getFullYear();
  const calMonthIndex = now.getMonth();
  const monthLabel = new Date(calYear, calMonthIndex, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
  const heatmapData = calculateMonthlyHeatmap({
    year: calYear,
    monthIndex: calMonthIndex,
    transactions,
    includeBills: heatmapIncludeBills,
  });

  const calPrefix = `${calYear}-${String(calMonthIndex + 1).padStart(2, '0')}-`;
  const billsByDate = new Map();
  for (const b of upcomingBillsAll) {
    const ymd = toLocalYmd(b.tgl_jatuh_tempo);
    if (!ymd || !ymd.startsWith(calPrefix)) continue;
    if (!billsByDate.has(ymd)) billsByDate.set(ymd, []);
    billsByDate.get(ymd).push(b);
  }

  const maintByDate = new Map();
  for (const m of maintenanceAgendas) {
    const ymd = toLocalYmd(m.tgl_jatuh_tempo);
    if (!ymd || !ymd.startsWith(calPrefix)) continue;
    if (!maintByDate.has(ymd)) maintByDate.set(ymd, []);
    maintByDate.get(ymd).push(m);
  }

  const txByDate = new Map();
  for (const tx of transactions) {
    const ymd = toLocalYmd(tx.tanggal_transaksi);
    if (!ymd || !ymd.startsWith(calPrefix)) continue;
    if (!txByDate.has(ymd)) txByDate.set(ymd, []);
    txByDate.get(ymd).push(tx);
  }

  const allGridCells = [
    ...Array.from({ length: heatmapData.leadingEmptyCells }).map(() => null),
    ...heatmapData.days,
  ];
  const todayGridIdx = allGridCells.findIndex((c) => c && c.ymd === todayYmd);
  const weekStartIdx = todayGridIdx >= 0 ? Math.floor(todayGridIdx / 7) * 7 : 0;
  const visibleCells = showCalDetail ? allGridCells : allGridCells.slice(weekStartIdx, weekStartIdx + 7);

  const emptyCells = '';
  const dayCells = visibleCells
    .map((d) => {
      if (!d) return '<div class="heatmap-cell is-empty"></div>';
      const hasBill = billsByDate.has(d.ymd);
      const hasMaint = maintByDate.has(d.ymd);
      const isSelected = selectedCalDate === d.ymd;
      const cls = [
        'heatmap-cell',
        'tabular-nums',
        d.level > 0 ? 'level-' + d.level : '',
        d.ymd === todayYmd ? 'is-today' : '',
        isSelected ? 'is-selected-day' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const dots =
        hasBill || hasMaint
          ? '<div class="cal-dot-row">' +
            (hasBill ? '<span class="cal-dot bill" title="Jatuh Tempo"></span>' : '') +
            (hasMaint ? '<span class="cal-dot maint" title="Maintenance"></span>' : '') +
            '</div>'
          : '';
      return (
        '<button type="button" class="' + cls + '" data-cal-ymd="' + d.ymd + '" style="' +
        (isSelected ? 'box-shadow:var(--neo-inset-sm);' : '') + '">' + d.day + dots + '</button>'
      );
    })
    .join('');

  const selTx = (txByDate.get(selectedCalDate) || []).sort((a, b) =>
    (b.tanggal_transaksi || '').localeCompare(a.tanggal_transaksi || '')
  );
  const selBills = billsByDate.get(selectedCalDate) || [];
  const selMaint = maintByDate.get(selectedCalDate) || [];
  const isSelDateClosed = isDateInClosedPeriod(selectedCalDate, periods);

  const calItemsHtml = (() => {
    const blocks = [];
    if (calDetailFilter === 'Semua' || calDetailFilter === 'Transaksi') {
      for (const tx of selTx) {
        const info = getRichTxInfo(tx, accountMap, categoryMap, memberMap);
        const amountClass =
          tx.tipe === 'Pemasukkan'
            ? 'amount-income'
            : tx.tipe === 'Transfer'
            ? 'amount-transfer'
            : 'amount-expense';
        const prefix = tx.tipe === 'Pemasukkan' ? '+' : tx.tipe === 'Pengeluaran' ? '-' : '';
        blocks.push(`
          <div class="tx-row" data-cal-tx-id="${tx.id_transaksi}" style="align-items:flex-start;">
            ${getCategoryIconHtml(info.kat, tx.tipe, 36)}
            <div class="tx-body">
              <div class="tx-title">${escapeHtml(info.katDisplay)}</div>
              <div class="meta-text">${escapeHtml(info.akunDisplay)}${info.tempat ? ' • ' + escapeHtml(info.tempat) : ''}</div>
              ${info.catatan ? `<div class="meta-text">${escapeHtml(info.catatan)}</div>` : ''}
            </div>
            <div class="tx-right">
              <div class="tx-amount ${amountClass} tabular-nums">${prefix}${formatRupiah(tx.nominal)}</div>
              <div class="meta-text tabular-nums">${escapeHtml(formatDateTimeShort(tx.tanggal_transaksi))}</div>
            </div>
          </div>
        `);
      }
    }
    if (calDetailFilter === 'Semua' || calDetailFilter === 'Jatuh Tempo') {
      for (const b of selBills) {
        blocks.push(`
          <div class="tx-row" style="cursor:default;">
            <span class="squircle-icon" style="width:36px;height:36px;color:var(--expense-text);">${uiIcon('bill', 16)}</span>
            <div class="tx-body">
              <div class="tx-title">${escapeHtml(b.nama_tagihan)}</div>
              <div class="meta-text">Jatuh Tempo • ${escapeHtml(b.status)}</div>
            </div>
            <div class="tx-right">
              <div class="tx-amount amount-expense tabular-nums">${formatRupiah(b.nominal)}</div>
            </div>
          </div>
        `);
      }
    }
    if (calDetailFilter === 'Semua' || calDetailFilter === 'Jadwal Maintenance') {
      for (const m of selMaint) {
        blocks.push(`
          <div class="tx-row" style="cursor:default;">
            <span class="squircle-icon" style="width:36px;height:36px;color:var(--brand-amber);">${uiIcon('wrench', 16)}</span>
            <div class="tx-body">
              <div class="tx-title">${escapeHtml(m.judul)}</div>
              <div class="meta-text">Maintenance${m.is_completed ? ' • Selesai' : ''}</div>
            </div>
            <div class="tx-right">
              <div class="tx-amount tabular-nums">${formatRupiah(m.estimasi_biaya)}</div>
            </div>
          </div>
        `);
      }
    }
    return blocks.length > 0
      ? `<div class="tx-list">${blocks.join('')}</div>`
      : '<div class="meta-text">Tidak ada aktivitas pada tanggal ini.</div>';
  })();

  const clock = getClockParts(now);
  const isAllOwnersAndTypes = isFilterAll(filterState);

  container.innerHTML = `
    <div class="app-shell">
      <header class="page-header" style="align-items:flex-start;">
        <div>
          <h1 class="page-title">Beranda</h1>
          <div data-role="live-clock" class="tabular-nums" style="font-size:1.05rem; font-weight:700; margin-top:4px; color:var(--text-primary);">${clock.timeStr}</div>
          <div data-role="live-date" class="meta-text">${escapeHtml(clock.dateStr)}</div>
        </div>
        <div class="header-actions-col">
          <div class="header-actions-row">
            <button type="button" class="neo-btn-icon ${hideBalance && hideBudget ? 'is-active' : ''}" data-role="toggle-global-eye" aria-label="Sembunyikan Semua Nominal">
              ${uiIcon(hideBalance && hideBudget ? 'eyeOff' : 'eye', 18)}
            </button>
            <button type="button" class="neo-btn-icon" data-role="open-account-settings" aria-label="Pengaturan Akun">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"></circle><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"></path></svg>
            </button>
            <button type="button" class="led-btn sync-badge ${showLedPanel ? 'is-active' : ''}" data-role="toggle-led-panel" aria-label="Status Sinkronisasi">
              <span class="led-dot ${!navigator.onLine ? 'is-error' : outboxCount + pendingConflicts.length > 0 ? 'is-warning' : ''}"></span>
              ${
                outboxCount + pendingConflicts.length > 0
                  ? `<span class="badge-dot tabular-nums">${outboxCount + pendingConflicts.length}</span>`
                  : ''
              }
            </button>
          </div>
          <button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">
            <span class="theme-switch-thumb">${uiIcon(theme === 'dark' ? 'moon' : 'sun', 14)}</span>
          </button>
        </div>
      </header>

      ${
        showLedPanel
          ? `
        <section class="neo-card led-panel">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div>
              <strong style="font-size:0.9rem;">Status Sync &amp; Antrean</strong>
              <div class="meta-text tabular-nums">
                ${navigator.onLine ? 'Online' : 'Offline'} • ${outboxCount} outbox • ${pendingConflicts.length} konflik
              </div>
            </div>
            <button type="button" class="neo-btn neo-btn-amber" data-role="sync" style="min-height:36px; padding:0 14px;" ${isSyncing ? 'disabled' : ''}>
              <span class="${isSyncing ? 'is-spinning' : ''}" style="display:inline-flex;">${uiIcon('sync', 15)}</span>
              ${isSyncing ? 'Sync...' : 'Refresh'}
            </button>
          </div>
        </section>
      `
          : ''
      }
      </header>

      ${
        pendingConflicts.length > 0
          ? `
        <div class="conflict-banner">
          <div>
            <strong style="font-size:0.875rem;">${pendingConflicts.length} konflik menunggu pilihan</strong>
            <div class="meta-text">Ketuk untuk membandingkan nilai C &amp; D.</div>
          </div>
          <button type="button" class="neo-btn neo-btn-amber" data-role="open-conflict">Tinjau</button>
        </div>
      `
          : ''
      }

      <!-- 1. Card Total Saldo Aktif (Unified Accordion) -->
      <section class="neo-accordion-card is-hero ${showSaldoDetail ? 'is-expanded' : ''}">
        <div class="neo-accordion-header" data-role="toggle-saldo-card">
          <div class="hero-top">
            <div>
              <div class="meta-text" style="display:flex;align-items:center;gap:6px;">
                <span>Total Saldo Aktif</span>
                <span class="neo-accordion-chevron">${uiIcon('chevronDown', 14)}</span>
              </div>
              <div class="hero-balance tabular-nums">${maskIfHidden(formatRupiah(totalSaldoAktif))}</div>
            </div>            
          </div>

          <div class="hero-mini-grid">
            <div class="neo-mini-panel">
              <span class="meta-text">Pemasukan</span>
              <span class="mini-amount amount-income tabular-nums">${maskIfHidden(formatRupiah(cashflow.totalPemasukkan))}</span>
            </div>
            <div class="neo-mini-panel">
              <span class="meta-text">Pengeluaran</span>
              <span class="mini-amount amount-expense tabular-nums">${maskIfHidden(formatRupiah(cashflow.totalPengeluaran))}</span>
            </div>
          </div>
        </div>

        ${
          showSaldoDetail
            ? `
          <div class="neo-accordion-body">
            <div class="section-header" style="margin:0;">
              <span>Detail Akun Keuangan</span>
              <div style="display:flex; align-items:center; gap:8px;">
                <span class="meta-text tabular-nums">${detailAccounts.length} akun</span>
                <button type="button" class="neo-chip active" data-role="beranda-add-akun" style="min-height:32px; padding:0 12px;">
                  ${uiIcon('plus', 13)} Tambah Akun
                </button>
              </div>
            </div>
            <input class="neo-input" type="search" data-role="akun-search" placeholder="Cari akun, tipe, atau pemilik..." value="${escapeHtml(accountSearchQuery)}" style="min-height:38px; padding:6px 12px; font-size:0.8125rem;" />
            <div class="chip-row" style="padding:2px 2px 4px;">
              ${members
                .filter((m) => m.peran !== 'Sistem')
                .map(
                  (m) =>
                    '<button type="button" class="neo-chip ' +
                    (filterState.owners.has(m.id_anggota) ? 'active' : '') +
                    '" data-chip-dim="owner" data-chip-val="' +
                    escapeHtml(m.id_anggota) +
                    '">' +
                    escapeHtml(m.nama) +
                    '</button>'
                )
                .join('')}
            </div>
            <div class="chip-row" style="padding:2px 2px 6px;">
              ${ACCOUNT_TYPES.map(
                (type) =>
                  '<button type="button" class="neo-chip ' +
                  (filterState.accountTypes.has(type) ? 'active' : '') +
                  '" data-chip-dim="accountType" data-chip-val="' +
                  escapeHtml(type) +
                  '">' +
                  escapeHtml(type) +
                  '</button>'
              ).join('')}
            </div>
            <div class="chip-row" style="padding:2px 2px 6px;">
              <button type="button" class="neo-chip" data-role="reset-akun-filter">Reset Filter</button>
            </div>
            ${(() => {
              const renderRows = (list) =>
                list
                  .map(
                    (a) =>
                      '<div class="tx-row" data-open-account="' +
                      escapeHtml(a.id_akun) +
                      '" style="cursor:pointer;">' +
                      getAccountLogoHtml(a.nama_akun, a.jenis_akun, 38) +
                      '<div class="tx-body">' +
                      '<div class="tx-title">' +
                      escapeHtml(a.nama_akun) +
                      '</div>' +
                      '<div class="meta-text">' +
                      escapeHtml(a.jenis_akun) +
                      (memberMap.has(a.id_anggota) ? ' • ' + escapeHtml(memberMap.get(a.id_anggota)) : '') +
                      '</div>' +
                      '</div>' +
                      '<div class="tx-right">' +
                      '<div class="tx-amount tabular-nums">' +
                      maskIfHidden(formatRupiah(a.saldo_terhitung)) +
                      '</div>' +
                      '</div>' +
                      '</div>'
                  )
                  .join('');

              if (detailAccounts.length === 0) {
                return '<div class="meta-text">Tidak ada akun sesuai filter.</div>';
              }

              const aktifList = detailAccounts.filter(
                (a) => a.jenis_akun !== 'Tabungan' && a.jenis_akun !== 'Kartu Kredit'
              );
              const tabunganList = detailAccounts.filter((a) => a.jenis_akun === 'Tabungan');
              const ccList = detailAccounts.filter((a) => a.jenis_akun === 'Kartu Kredit');
              const sumSaldo = (list) => list.reduce((acc, item) => acc + Number(item.saldo_terhitung || 0), 0);

              let html = '';
              if (aktifList.length > 0) {
                html += '<div class="tx-list">' + renderRows(aktifList) + '</div>';
              }
              if (tabunganList.length > 0) {
                html +=
                  '<div style="display:flex; flex-direction:column; gap:8px; margin-top:12px; padding-top:12px; border-top:1px solid rgba(0,0,0,0.08);">' +
                  '<div style="display:flex; justify-content:space-between; align-items:center;">' +
                  '<span class="meta-text" style="font-weight:700;">Tabungan</span>' +
                  '<strong class="tabular-nums" style="font-size:0.875rem;">' +
                  maskIfHidden(formatRupiah(sumSaldo(tabunganList))) +
                  '</strong>' +
                  '</div>' +
                  '<div class="tx-list">' +
                  renderRows(tabunganList) +
                  '</div>' +
                  '</div>';
              }
              if (ccList.length > 0) {
                html +=
                  '<div style="display:flex; flex-direction:column; gap:8px; margin-top:12px; padding-top:12px; border-top:1px solid rgba(0,0,0,0.08);">' +
                  '<div style="display:flex; justify-content:space-between; align-items:center;">' +
                  '<span class="meta-text" style="font-weight:700;">Kartu Kredit</span>' +
                  '<strong class="tabular-nums" style="font-size:0.875rem;">' +
                  maskIfHidden(formatRupiah(sumSaldo(ccList))) +
                  '</strong>' +
                  '</div>' +
                  '<div class="tx-list">' +
                  renderRows(ccList) +
                  '</div>' +
                  '</div>';
              }
              return html;
            })()}
          </div>
        `
            : ''
        }
      </section>

      <!-- 2. Card Budget (Unified Accordion + Eye Toggle + 3-Layer Tree) -->
      <section class="neo-accordion-card ${showBudgetDetail ? 'is-expanded' : ''}">
        <div class="neo-accordion-header" data-role="toggle-budget-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
            <div>
              <div class="meta-text" style="display:flex;align-items:center;gap:6px;">
                <span>Grand Total Budget</span>
                <span class="neo-accordion-chevron">${uiIcon('chevronDown', 14)}</span>
              </div>
              <strong class="tabular-nums" style="font-size:1.125rem;">${maskBudgetIfHidden(formatRupiah(budgetSummary.grandTotalBudget))}</strong>
            </div>
            <div style="display:flex; align-items:center; gap:10px;">
              <div style="text-align:right;">
                <div class="meta-text">Saldo Bebas</div>
                <strong class="tabular-nums ${saldoBebas < 0 ? 'amount-expense' : 'amount-income'}" style="font-size:1rem;">${maskBudgetIfHidden(formatRupiah(saldoBebas))}</strong>
              </div>
            </div>
          </div>

          <div class="neo-progress-track">
            <div class="neo-progress-fill ${budgetSummary.sisaBudget < 0 ? 'is-danger' : ''}" style="width:${budgetPctAll}%"></div>
          </div>

          <div style="display:flex; justify-content:space-between; font-size:0.8125rem;">
            <span class="meta-text tabular-nums">Terpakai ${maskBudgetIfHidden(formatRupiah(budgetSummary.totalRealisasi))} (${budgetPctAll}%)</span>
            <strong class="tabular-nums ${budgetSummary.sisaBudget < 0 ? 'amount-expense' : 'amount-income'}">
              Sisa ${maskBudgetIfHidden(formatRupiah(budgetSummary.sisaBudget))}
            </strong>
          </div>
        </div>

        ${
          showBudgetDetail
            ? `
          <div class="neo-accordion-body">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
              <div>
                <div style="font-size:0.9375rem; font-weight:600;">Detail Budget Aktif</div>
                <div class="meta-text">${escapeHtml(activePeriode?.nama_periode || 'Periode aktif belum ada')}</div>
              </div>
              <input class="neo-input" type="search" data-role="budget-search" placeholder="Cari kategori / sub..." value="${escapeHtml(budgetSearchQuery)}" style="width:160px; min-height:36px; padding:6px 10px; font-size:0.8125rem;" />
            </div>

            ${
              displayedBudgetTree.length === 0
                ? '<div class="meta-text">Belum ada kategori budget pada periode aktif.</div>'
                : displayedBudgetTree
                    .map((k) => {
                      const pct =
                        k.total_budget > 0
                          ? Math.min(100, Math.round((k.realisasi / k.total_budget) * 100))
                          : 0;
                      const isCatOpen = expandedBudgetCatIds.has(k.id_kategori);
                      const hasL1Children = k.sub_kategori.length > 0 || k.tagihan_items.length > 0;
                      return `
                        <div class="budget-tree-item">
                          <div class="budget-tree-head" data-toggle-bcat="${k.id_kategori}">
                            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                              ${getCategoryIconHtml(k.nama_kategori, k.tipe, 32)}
                              <strong style="font-size:0.875rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(k.nama_kategori)}</strong>
                            </div>
                            <span class="meta-text tabular-nums" style="display:inline-flex;align-items:center;gap:4px;">
                              ${pct}% ${uiIcon(isCatOpen ? 'chevronDown' : 'chevronRight', 14)}
                            </span>
                          </div>
                          <div class="neo-progress-track">
                            <div class="neo-progress-fill ${k.sisa < 0 ? 'is-danger' : ''}" style="width:${pct}%"></div>
                          </div>
                          <div style="display:flex; justify-content:space-between; font-size:0.75rem;">
                            <span class="meta-text tabular-nums">Terpakai ${maskBudgetIfHidden(formatRupiah(k.realisasi))} / ${maskBudgetIfHidden(formatRupiah(k.total_budget))}</span>
                            <strong class="tabular-nums ${k.sisa < 0 ? 'amount-expense' : 'amount-income'}">Sisa ${maskBudgetIfHidden(formatRupiah(k.sisa))}</strong>
                          </div>

                          ${
                            isCatOpen
                              ? `
                            <div class="budget-tree-children">
                              ${
                                k.input_user > 0 && hasL1Children
                                  ? `<div class="tabular-nums" style="font-size:0.75rem; font-weight:600; color:var(--text-primary); padding:4px 8px; border-radius:8px; background:var(--bg-surface); box-shadow:var(--neo-raised-sm); align-self:flex-start;">Input manual: <strong>${formatRupiah(k.input_user)}</strong></div>`
                                  : ''
                              }
                              ${
                                !hasL1Children
                                  ? '<div class="meta-text">Tidak ada sub kategori atau tagihan terkait.</div>'
                                  : `
                                    ${k.sub_kategori
                                      .map((sub) => {
                                        const isSubOpen = expandedBudgetSubIds.has(sub.id_kategori);
                                        const subBills = sub.tagihan_items || [];
                                        return `
                                          <div class="budget-sub-item">
                                            <div class="budget-tree-head" data-toggle-bsub="${sub.id_kategori}">
                                              <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                                                ${getCategoryIconHtml(sub.nama_kategori, sub.tipe, 26)}
                                                <strong style="font-size:0.8125rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(sub.nama_kategori)}</strong>
                                              </div>
                                              <span class="meta-text tabular-nums" style="display:inline-flex;align-items:center;gap:4px;">
                                                ${formatRupiah(sub.total_budget)} ${uiIcon(isSubOpen ? 'chevronDown' : 'chevronRight', 13)}
                                              </span>
                                            </div>
                                            <div style="display:flex; justify-content:space-between; font-size:0.72rem;">
                                              <span class="meta-text tabular-nums">Terpakai ${formatRupiah(sub.realisasi)}</span>
                                              <span class="tabular-nums ${sub.sisa < 0 ? 'amount-expense' : 'amount-income'}">Sisa ${formatRupiah(sub.sisa)}</span>
                                            </div>
                                            ${
                                              isSubOpen
                                                ? `
                                              <div class="budget-tree-children">
                                                ${
                                                  sub.input_user > 0 && subBills.length > 0
                                                    ? `<div class="tabular-nums" style="font-size:0.75rem; font-weight:600; color:var(--text-primary); padding:4px 8px; border-radius:8px; background:var(--bg-surface); box-shadow:var(--neo-raised-sm); align-self:flex-start;">Input manual: <strong>${formatRupiah(sub.input_user)}</strong></div>`
                                                    : ''
                                                }
                                                ${
                                                  subBills.length === 0
                                                    ? '<div class="meta-text">Tidak ada tagihan terkait.</div>'
                                                    : renderBillItemsMini(subBills)
                                                }
                                              </div>
                                            `
                                                : ''
                                            }
                                          </div>
                                        `;
                                      })
                                      .join('')}
                                    ${renderBillItemsMini(k.tagihan_items)}
                                  `
                              }
                            </div>
                          `
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')
            }
          </div>
        `
            : ''
        }
      </section>

      <!-- 3. Card Transaksi Terakhir -->
      <section class="neo-card" data-role="card-recent-tx" style="cursor:pointer;">
        <div class="section-header" style="margin-top:0;">
          <span>Transaksi Terakhir</span>
          <span class="meta-text" style="display:inline-flex;align-items:center;gap:4px;">Lihat Semua ${uiIcon('chevronRight', 14)}</span>
        </div>
        ${
          recentTx.length === 0
            ? '<div class="meta-text">Belum ada transaksi tercatat. Ketuk tombol + di kanan bawah untuk mulai.</div>'
            : `<div class="tx-list">
                ${recentTx
                  .map((tx) => {
                    const info = getRichTxInfo(tx, accountMap, categoryMap, memberMap);
                    const amountClass =
                      tx.tipe === 'Pemasukkan'
                        ? 'amount-income'
                        : tx.tipe === 'Transfer'
                        ? 'amount-transfer'
                        : 'amount-expense';
                    const prefix = tx.tipe === 'Pemasukkan' ? '+' : tx.tipe === 'Pengeluaran' ? '-' : '';
                    return `
                      <div class="tx-row" style="align-items:flex-start;">
                        ${getCategoryIconHtml(info.kat, tx.tipe, 40)}
                        <div class="tx-body">
                          <div class="tx-title">${escapeHtml(info.katDisplay)}</div>
                          <div class="meta-text">${escapeHtml(info.akunDisplay)}${info.tempat ? ' • ' + escapeHtml(info.tempat) : ''}</div>
                          ${info.catatan ? `<div class="meta-text" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(info.catatan)}</div>` : ''}
                        </div>
                        <div class="tx-right">
                          <div class="tx-amount ${amountClass} tabular-nums">${prefix}${formatRupiah(tx.nominal)}</div>
                          <div class="meta-text tabular-nums">${escapeHtml(formatDateTimeShort(tx.tanggal_transaksi))}</div>
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>

      <!-- 4. Card Jadwal Terdekat (Unified Accordion) -->
      <section class="neo-accordion-card ${showScheduleDetail ? 'is-expanded' : ''}">
        <div class="neo-accordion-header" data-role="toggle-schedule-card">
          <div class="section-header" style="margin:0;">
            <span style="display:inline-flex;align-items:center;gap:6px;">
              <span>Jadwal Terdekat</span>
              <span class="neo-accordion-chevron">${uiIcon('chevronDown', 14)}</span>
            </span>
            <span class="meta-text tabular-nums">${nearest7Days.length} item (7 hari)</span>
          </div>
          ${
            nearest3Preview.length === 0
              ? '<div class="meta-text">Tidak ada jadwal jatuh tempo atau maintenance dalam 7 hari ke depan.</div>'
              : `<div class="tx-list">
                  ${nearest3Preview
                    .map((item) => {
                      const isBill = item.kind === 'Jatuh Tempo';
                      return `
                        <div class="tx-row">
                          <span class="squircle-icon" style="color:${isBill ? 'var(--expense-text)' : 'var(--brand-amber)'};">
                            ${uiIcon(isBill ? 'bill' : 'wrench', 18)}
                          </span>
                          <div class="tx-body">
                            <div class="tx-title">${escapeHtml(item.title)}</div>
                            <div class="meta-text tabular-nums">${escapeHtml(item.kind)} • ${escapeHtml(formatShortDateYmd(item.dateYmd))}</div>
                          </div>
                          <div class="tx-right">
                            <div class="tx-amount ${isBill ? 'amount-expense' : ''} tabular-nums">${formatRupiah(item.nominal)}</div>
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>

        ${
          showScheduleDetail
            ? `
          <div class="neo-accordion-body">
            <div class="section-header" style="margin:0;">
              <span>Detail Jadwal Terdekat</span>
              <span class="meta-text tabular-nums">${filteredSchedulesDetail.length} item</span>
            </div>
            <div class="chip-row" style="padding:2px 2px 4px;">
              ${['Jatuh Tempo', 'Jadwal Maintenance']
                .map(
                  (t) =>
                    '<button type="button" class="neo-chip ' +
                    (scheduleTypeFilter === t ? 'active' : '') +
                    '" data-sched-type="' + t + '">' + t + '</button>'
                )
                .join('')}
            </div>
            <div class="chip-row" style="padding:0 2px 6px;">
              <button type="button" class="neo-chip ${scheduleRangeFilter === '7d' ? 'active' : ''}" data-sched-range="7d">Seminggu ke depan</button>
              <button type="button" class="neo-chip ${scheduleRangeFilter === '30d' ? 'active' : ''}" data-sched-range="30d">Sebulan ke depan</button>
            </div>
            <div class="chip-row" style="padding:0 2px 6px;">
              <button type="button" class="neo-chip" data-role="reset-sched-filter">Reset Filter</button>
            </div>
            ${
              filteredSchedulesDetail.length === 0
                ? '<div class="meta-text">Tidak ada jadwal pada filter ini.</div>'
                : `<div class="tx-list">
                    ${filteredSchedulesDetail
                      .map((item) => {
                        const isBill = item.kind === 'Jatuh Tempo';
                        return `
                          <div class="tx-row" style="cursor:default;">
                            <span class="squircle-icon" style="width:36px;height:36px;color:${isBill ? 'var(--expense-text)' : 'var(--brand-amber)'};">
                              ${uiIcon(isBill ? 'bill' : 'wrench', 16)}
                            </span>
                            <div class="tx-body">
                              <div class="tx-title">${escapeHtml(item.title)}</div>
                              <div class="meta-text tabular-nums">${escapeHtml(item.kind)} • ${escapeHtml(formatShortDateYmd(item.dateYmd))}</div>
                            </div>
                            <div class="tx-right">
                              <div class="tx-amount ${isBill ? 'amount-expense' : ''} tabular-nums">${formatRupiah(item.nominal)}</div>
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
            }
          </div>
        `
            : ''
        }
      </section>

      <!-- 5. Card Kalender Terpadu (Unified Accordion Card) -->
      <section class="neo-accordion-card ${showCalDetail ? 'is-expanded' : ''}">
        <div class="neo-accordion-header" data-role="toggle-cal-card" style="cursor:pointer; ...">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <div style="font-size:0.9375rem; font-weight:600;">Kalender Terpadu</div>
              <div class="meta-text tabular-nums">${escapeHtml(monthLabel)} • Rata-rata ${formatRupiah(heatmapData.dailyAverage)}/hari</div>
            </div>
            <label style="display:flex; align-items:center; gap:6px; font-size:0.75rem; color:var(--text-secondary); cursor:pointer;">
              <input type="checkbox" data-role="hm-bills" ${heatmapIncludeBills ? 'checked' : ''} style="width:16px; height:16px;" />
              <span>+Tagihan</span>
            </label>
          </div>

          <div style="display:flex; gap:12px; font-size:0.75rem;" class="meta-text">
            <span style="display:inline-flex;align-items:center;gap:4px;"><span class="cal-dot bill"></span>Jatuh Tempo</span>
            <span style="display:inline-flex;align-items:center;gap:4px;"><span class="cal-dot maint"></span>Maintenance</span>
          </div>

          <div class="heatmap-weekdays" style="margin-bottom:0;">
            ${WEEKDAYS.map((w) => `<span>${w}</span>`).join('')}
          </div>
          <div class="heatmap-grid">${dayCells}</div>
        </div>

        <div style="display:flex; flex-direction:column; gap:10px; padding:12px 18px 18px; border-top:1px solid rgba(0,0,0,0.06);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <strong class="tabular-nums" style="font-size:0.875rem;">${escapeHtml(formatShortDateYmd(selectedCalDate))}</strong>
              ${
                selectedCalDate !== todayYmd
                  ? '<button type="button" class="neo-chip" data-role="cal-today" style="min-height:28px; padding:0 10px; font-size:0.72rem;">Hari Ini</button>'
                  : ''
              }
            </div>
            ${
              isSelDateClosed
                ? `<span class="meta-text" style="display:inline-flex;align-items:center;gap:4px;">${uiIcon('lock', 13)} Tutup Buku</span>`
                : `<button type="button" class="neo-chip active" data-role="cal-quick-add" style="min-height:32px; padding:0 12px;">${uiIcon('plus', 13)} Tambah Transaksi</button>`
            }
          </div>
          ${calItemsHtml}
        </div>
      </section>
    </div>
  `;

  if (clockIntervalId) {
    clearInterval(clockIntervalId);
    clockIntervalId = null;
  }
  clockIntervalId = setInterval(() => {
    const clockEl = container.querySelector('[data-role="live-clock"]');
    const dateEl = container.querySelector('[data-role="live-date"]');
    if (!clockEl || !dateEl || !document.body.contains(clockEl)) {
      clearInterval(clockIntervalId);
      clockIntervalId = null;
      return;
    }
    const nextClock = getClockParts(new Date());
    clockEl.textContent = nextClock.timeStr;
    dateEl.textContent = nextClock.dateStr;
  }, 15000);

  const rerender = () =>
    renderBerandaPage(container, {
      currentActorId,
      theme,
      onToggleTheme,
      onManualSync,
      onOpenConflict,
      onOpenTx,
      onQuickAddDate,
      onOpenAccount,
      isSyncing,
      onOpenAccountSettings,
    });

  container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
    if (onToggleTheme) onToggleTheme();
  });
  container.querySelector('[data-role="toggle-global-eye"]')?.addEventListener('click', () => {
    const nextHidden = !(hideBalance && hideBudget);
    hideBalance = nextHidden;
    hideBudget = nextHidden;
    rerender();
  });
  container.querySelector('[data-role="open-account-settings"]')?.addEventListener('click', () => {
    if (onOpenAccountSettings) onOpenAccountSettings();
  });
  container.querySelector('[data-role="toggle-led-panel"]')?.addEventListener('click', () => {
    showLedPanel = !showLedPanel;
    rerender();
  });
  container.querySelector('[data-role="sync"]')?.addEventListener('click', () => {
    if (onManualSync) onManualSync();
  });
  container.querySelector('[data-role="open-conflict"]')?.addEventListener('click', () => {
    if (onOpenConflict && pendingConflicts[0]) onOpenConflict(pendingConflicts[0]);
  });

  // Card 1: Total Saldo Aktif
  container.querySelector('[data-role="toggle-saldo-card"]')?.addEventListener('click', () => {
    showSaldoDetail = !showSaldoDetail;
    rerender();
  });
  container.querySelector('[data-role="beranda-add-akun"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openAddAkunModal({
      currentActorId,
      onSaved: () => rerender(),
    });
  });
  for (const chip of container.querySelectorAll('[data-chip-dim]')) {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      filterState = toggleFilterChip(filterState, chip.dataset.chipDim, chip.dataset.chipVal);
      rerender();
    });
  }
  container.querySelector('[data-role="akun-search"]')?.addEventListener('input', async (e) => {
    accountSearchQuery = e.target.value;
    const pos = e.target.selectionStart ?? accountSearchQuery.length;
    await rerender();
    const nextInput = container.querySelector('[data-role="akun-search"]');
    if (nextInput) {
      nextInput.focus();
      try {
        nextInput.setSelectionRange(pos, pos);
      } catch {}
    }
  });
  container.querySelector('[data-role="reset-akun-filter"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    filterState = createEmptyFilterState();
    accountSearchQuery = '';
    rerender();
  });
  for (const row of container.querySelectorAll('[data-open-account]')) {
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onOpenAccount) onOpenAccount(row.dataset.openAccount);
    });
  }

  // Card 2: Budget
  container.querySelector('[data-role="toggle-budget-card"]')?.addEventListener('click', () => {
    showBudgetDetail = !showBudgetDetail;
    rerender();
  });
  container.querySelector('[data-role="budget-search"]')?.addEventListener('input', async (e) => {
    budgetSearchQuery = e.target.value;
    const pos = e.target.selectionStart ?? budgetSearchQuery.length;
    await rerender();
    const nextInput = container.querySelector('[data-role="budget-search"]');
    if (nextInput) {
      nextInput.focus();
      try {
        nextInput.setSelectionRange(pos, pos);
      } catch {}
    }
  });
  for (const el of container.querySelectorAll('[data-toggle-bcat]')) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.dataset.toggleBcat;
      if (expandedBudgetCatIds.has(id)) expandedBudgetCatIds.delete(id);
      else expandedBudgetCatIds.add(id);
      rerender();
    });
  }
  for (const el of container.querySelectorAll('[data-toggle-bsub]')) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.dataset.toggleBsub;
      if (expandedBudgetSubIds.has(id)) expandedBudgetSubIds.delete(id);
      else expandedBudgetSubIds.add(id);
      rerender();
    });
  }

  // Card 3: Transaksi Terakhir
  container.querySelector('[data-role="card-recent-tx"]')?.addEventListener('click', () => {
    if (onOpenTx) onOpenTx();
  });

  // Card 4: Jadwal Terdekat
  container.querySelector('[data-role="toggle-schedule-card"]')?.addEventListener('click', () => {
    showScheduleDetail = !showScheduleDetail;
    rerender();
  });
  for (const btn of container.querySelectorAll('[data-sched-type]')) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      scheduleTypeFilter = btn.dataset.schedType;
      rerender();
    });
  }
  for (const btn of container.querySelectorAll('[data-sched-range]')) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      scheduleRangeFilter = btn.dataset.schedRange;
      rerender();
    });
  }
  container.querySelector('[data-role="reset-sched-filter"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    scheduleTypeFilter = 'Semua';
    scheduleRangeFilter = '7d';
    rerender();
  });

  // Card 5: Kalender Terpadu
  container.querySelector('[data-role="toggle-cal-card"]')?.addEventListener('click', (e) => {
    if (e.target.closest('label') || e.target.closest('input') || e.target.closest('[data-cal-ymd]')) return;
    showCalDetail = !showCalDetail;
    rerender();
  });
  for (const cell of container.querySelectorAll('[data-cal-ymd]')) {
    cell.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedCalDate = cell.dataset.calYmd;
      rerender();
    });
  }
  container.querySelector('[data-role="cal-today"]')?.addEventListener('click', () => {
    selectedCalDate = todayYmd;
    rerender();
  });
  container.querySelector('[data-role="cal-quick-add"]')?.addEventListener('click', () => {
    if (onQuickAddDate) onQuickAddDate(selectedCalDate);
  });
  for (const row of container.querySelectorAll('[data-cal-tx-id]')) {
    row.addEventListener('click', () => {
      if (onOpenTx) onOpenTx(row.dataset.calTxId);
    });
  }

  enhanceNeoControls(container);
}
