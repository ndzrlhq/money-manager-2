import { getActiveRows } from '../../db/dexieClient.js';
import { formatRupiah } from '../../domain/balanceCalculator.js';
import { isDateInClosedPeriod, toLocalYmd } from '../../domain/budgetEngine.js';
import { openTransactionDetailModal } from '../components/transactionDetailModal.js';
import { getCategoryIconHtml, uiIcon } from '../components/icons.js';

let searchQuery = '';
let typeFilter = 'Semua';

const TYPE_FILTERS = ['Semua', 'Pengeluaran', 'Pemasukkan', 'Transfer'];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getDateGroupLabel(ymd) {
  const today = toLocalYmd(new Date());
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = toLocalYmd(y);

  if (ymd === today) return 'Hari ini';
  if (ymd === yesterday) return 'Kemarin';

  const [yr, mo, da] = ymd.split('-').map(Number);
  return new Date(yr, mo - 1, da).toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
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

export async function renderTransaksiPage(
  container,
  { currentActorId = null, theme = 'light', onToggleTheme, onAfterMutate } = {}
) {
  const [transactions, accounts, categories, periods, members] = await Promise.all([
    getActiveRows('transaksi'),
    getActiveRows('akun_keuangan'),
    getActiveRows('kategori'),
    getActiveRows('periode_budget'),
    getActiveRows('anggota_keluarga'),
  ]);

  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const accountMap = new Map(accounts.map((a) => [a.id_akun, a]));
  const categoryMap = new Map(categories.map((c) => [c.id_kategori, c]));

  const formatAccOwner = (acc) => {
    if (!acc) return '';
    const owner = memberMap.get(acc.id_anggota);
    return owner ? `${acc.nama_akun} • ${owner}` : acc.nama_akun;
  };

  const q = searchQuery.trim().toLowerCase();
  const filtered = transactions
    .filter((tx) => {
      if (typeFilter !== 'Semua' && tx.tipe !== typeFilter) return false;
      if (!q) return true;

      const katName = (categoryMap.get(tx.id_kategori)?.nama_kategori || '').toLowerCase();
      const asalName = (accountMap.get(tx.id_akun_asal)?.nama_akun || '').toLowerCase();
      const tujuanName = (accountMap.get(tx.id_akun_tujuan)?.nama_akun || '').toLowerCase();
      const note = (tx.catatan || '').toLowerCase();
      const place = (tx.tempat || '').toLowerCase();

      return (
        katName.includes(q) ||
        asalName.includes(q) ||
        tujuanName.includes(q) ||
        note.includes(q) ||
        place.includes(q)
      );
    })
    .sort((a, b) => (b.tanggal_transaksi || '').localeCompare(a.tanggal_transaksi || ''));

  // Kelompokkan per tanggal lokal (YYYY-MM-DD)
  const grouped = new Map();
  for (const tx of filtered) {
    const ymd = toLocalYmd(tx.tanggal_transaksi) || '0000-00-00';
    if (!grouped.has(ymd)) grouped.set(ymd, []);
    grouped.get(ymd).push(tx);
  }

  const chipsHtml =
  TYPE_FILTERS.filter((t) => t !== 'Semua')
    .map(
      (t) =>
        '<button type="button" class="neo-chip ' +
        (typeFilter === t ? 'active' : '') +
        '" data-type-chip="' +
        t +
        '">' +
        t +
        '</button>'
    )
    .join('') +
  '<button type="button" class="neo-chip" data-type-chip="Semua">Reset Filter</button>';

  let groupsHtml = '';
  if (grouped.size === 0) {
    groupsHtml =
      '<section class="neo-card"><div class="meta-text">Tidak ada transaksi yang cocok dengan pencarian atau filter.</div></section>';
  } else {
    for (const [ymd, list] of grouped.entries()) {
      const rowsHtml = list
        .map((tx, idx) => {
          const cat = categoryMap.get(tx.id_kategori);
          const parentCat = cat?.parent_id ? categoryMap.get(cat.parent_id) : null;
          const kat = cat?.nama_kategori || 'Tanpa Kategori';
          const katDisplay = parentCat ? `${parentCat.nama_kategori} • ${kat}` : kat;
          const asal = formatAccOwner(accountMap.get(tx.id_akun_asal));
          const tujuan = formatAccOwner(accountMap.get(tx.id_akun_tujuan));
          const sumber = tx.tipe === 'Transfer' && asal && tujuan ? asal + ' → ' + tujuan : asal || tujuan || '-';
          const tempat = tx.tempat ? ' • ' + tx.tempat : '';
          const locked = isDateInClosedPeriod(tx.tanggal_transaksi, periods);
          const amountClass =
            tx.tipe === 'Pemasukkan'
              ? 'amount-income'
              : tx.tipe === 'Transfer'
              ? 'amount-transfer'
              : 'amount-expense';
          const prefix = tx.tipe === 'Pemasukkan' ? '+' : tx.tipe === 'Pengeluaran' ? '-' : '';
          const iconHtml = getCategoryIconHtml(kat, tx.tipe, 44);
          const lockHtml = locked
            ? ' <span style="display:inline-flex;vertical-align:middle;color:var(--text-secondary);">' + uiIcon('lock', 13) + '</span>'
            : '';
          const noteHtml = tx.catatan
            ? '<div class="meta-text" style="margin-top:4px; line-height:1.4; word-break:break-word;">' +
              escapeHtml(tx.catatan) +
              '</div>'
            : '';

          return (
            '<div class="tx-row" data-tx-id="' +
            escapeHtml(tx.id_transaksi) +
            '" style="align-items:flex-start; gap:14px; padding:12px 0;' +
            (idx > 0
              ? ' border-top:1px solid color-mix(in srgb, var(--shadow-dark) 40%, transparent);'
              : '') +
            '">' +
            iconHtml +
            '<div class="tx-body" style="display:flex; flex-direction:column; gap:2px;">' +
            '<div class="tx-title" style="white-space:normal; line-height:1.3;">' + escapeHtml(katDisplay) + lockHtml + '</div>' +
            '<div class="meta-text" style="line-height:1.35;">' + escapeHtml(sumber + tempat) + '</div>' +
            noteHtml +
            '</div>' +
            '<div class="tx-right" style="display:flex; flex-direction:column; gap:3px;">' +
            '<div class="tx-amount ' + amountClass + ' tabular-nums">' + prefix + formatRupiah(tx.nominal) + '</div>' +
            '<div class="meta-text tabular-nums">' + escapeHtml(formatDateTimeShort(tx.tanggal_transaksi)) + '</div>' +
            '</div>' +
            '</div>'
          );
        })
        .join('');

      groupsHtml +=
        '<section>' +
        '<div class="section-header">' +
        '<span>' + escapeHtml(getDateGroupLabel(ymd)) + '</span>' +
        '<span class="meta-text tabular-nums">' + list.length + ' transaksi</span>' +
        '</div>' +
        '<div class="neo-card" style="padding:8px 16px;"><div class="tx-list" style="gap:0;">' +
        rowsHtml +
        '</div></div>' +
        '</section>';
    }
  }

  container.innerHTML =
    '<div class="app-shell">' +
    '<header class="page-header">' +
    '<h1 class="page-title">Transaksi</h1>' +
    '<button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">' +
    '<span class="theme-switch-thumb">' + uiIcon(theme === 'dark' ? 'moon' : 'sun', 14) + '</span>' +
    '</button>' +
    '</header>' +
    '<input type="search" class="neo-input" data-role="search" value="' +
    escapeHtml(searchQuery) +
    '" placeholder="Cari kategori, akun, tempat, atau catatan..." />' +
    '<div class="chip-row">' + chipsHtml + '</div>' +
    groupsHtml +
    '</div>';

  container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
    if (onToggleTheme) onToggleTheme();
  });

  const searchInput = container.querySelector('[data-role="search"]');
  searchInput?.addEventListener('input', async (e) => {
    searchQuery = e.target.value;
    const pos = e.target.selectionStart ?? searchQuery.length;
    await renderTransaksiPage(container, { currentActorId, theme, onToggleTheme, onAfterMutate });
    const nextInput = container.querySelector('[data-role="search"]');
    if (nextInput) {
      nextInput.focus();
      try {
        nextInput.setSelectionRange(pos, pos);
      } catch {}
    }
  });

  for (const chip of container.querySelectorAll('[data-type-chip]')) {
    chip.addEventListener('click', () => {
      typeFilter = chip.dataset.typeChip;
      renderTransaksiPage(container, { currentActorId, theme, onToggleTheme, onAfterMutate });
    });
  }

  for (const row of container.querySelectorAll('[data-tx-id]')) {
    row.addEventListener('click', () => {
      openTransactionDetailModal(row.dataset.txId, {
        currentActorId,
        onAfterMutate: async () => {
          if (onAfterMutate) await onAfterMutate();
          renderTransaksiPage(container, { currentActorId, theme, onToggleTheme, onAfterMutate });
        },
      });
    });
  }
}