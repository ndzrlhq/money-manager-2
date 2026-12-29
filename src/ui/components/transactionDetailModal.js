import { getActiveRows } from '../../db/dexieClient.js';
import { localSoftDelete, localUpdate } from '../../db/outboxQueue.js';
import { formatRupiah } from '../../domain/balanceCalculator.js';
import { findPeriodByDate, isDateInClosedPeriod, toLocalYmd } from '../../domain/budgetEngine.js';
import { neoConfirm, showNeoToast } from './neoFeedback.js';
import { openTransactionForm } from './transactionForm.js';
import { getCategoryIconHtml, uiIcon } from './icons.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatFullDateTime(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  const datePart = d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} • ${timePart}`;
}

function renderDetailRow(label, value) {
  if (!value) return '';
  return (
    '<div class="tx-detail-row">' +
    '<span class="tx-detail-label">' +
    escapeHtml(label) +
    '</span>' +
    '<span class="tx-detail-val">' +
    escapeHtml(value) +
    '</span>' +
    '</div>'
  );
}

/**
 * Membuka modal detail transaksi lengkap beserta opsi Edit & Hapus.
 */
export async function openTransactionDetailModal(
  txId,
  { currentActorId = null, onAfterMutate } = {}
) {
  const [transactions, accounts, categories, periods, goals, bills, members] = await Promise.all([
    getActiveRows('transaksi'),
    getActiveRows('akun_keuangan'),
    getActiveRows('kategori'),
    getActiveRows('periode_budget'),
    getActiveRows('goals_tabungan'),
    getActiveRows('tagihan_cicilan'),
    getActiveRows('anggota_keluarga'),
  ]);

  const tx = transactions.find((t) => t.id_transaksi === txId);
  if (!tx) {
    showNeoToast('Transaksi tidak ditemukan.', { type: 'error' });
    return;
  }

  const accountMap = new Map(accounts.map((a) => [a.id_akun, a]));
  const categoryMap = new Map(categories.map((c) => [c.id_kategori, c]));
  const goalMap = new Map(goals.map((g) => [g.id_goal, g]));
  const billMap = new Map(bills.map((b) => [b.id_tagihan, b]));
  const memberMap = new Map(members.map((m) => [m.id_anggota, m]));

  const katName = categoryMap.get(tx.id_kategori)?.nama_kategori || 'Tanpa Kategori';
  const asalName = accountMap.get(tx.id_akun_asal)?.nama_akun || '';
  const tujuanName = accountMap.get(tx.id_akun_tujuan)?.nama_akun || '';
  const akunLabel =
    tx.tipe === 'Transfer' && asalName && tujuanName
      ? `${asalName} → ${tujuanName}`
      : asalName || tujuanName || '-';

  const ymd = toLocalYmd(tx.tanggal_transaksi);
  const matchedPeriod =
    periods.find((p) => p.id_periode === tx.id_periode) || findPeriodByDate(ymd, periods);
  const isClosed = isDateInClosedPeriod(tx.tanggal_transaksi, periods);

  const linkedAdminTx = transactions.find((t) => t.parent_id_transaksi === tx.id_transaksi);
  const goalName = tx.id_goal ? goalMap.get(tx.id_goal)?.nama_goal : null;
  const billName = tx.id_tagihan ? billMap.get(tx.id_tagihan)?.nama_tagihan : null;
  const actorName = tx.id_anggota ? memberMap.get(tx.id_anggota)?.nama : null;

  const amountClass =
    tx.tipe === 'Pemasukkan'
      ? 'amount-income'
      : tx.tipe === 'Transfer'
      ? 'amount-transfer'
      : 'amount-expense';
  const prefix = tx.tipe === 'Pemasukkan' ? '+' : tx.tipe === 'Pengeluaran' ? '-' : '';
  const iconHtml = getCategoryIconHtml(katName, tx.tipe, 44);

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Detail Transaksi">' +
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<div style="display:flex; align-items:center; gap:10px; min-width:0;">' +
    iconHtml +
    '<div style="min-width:0;">' +
    '<h2 class="page-title" style="font-size:1.05rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' +
    escapeHtml(katName) +
    '</h2>' +
    '<div class="meta-text">' +
    escapeHtml(tx.tipe) +
    '</div>' +
    '</div>' +
    '</div>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' +
    uiIcon('x', 18) +
    '</button>' +
    '</div>' +
    '<div class="tx-detail-hero">' +
    '<div class="tx-detail-amount ' +
    amountClass +
    ' tabular-nums">' +
    prefix +
    formatRupiah(tx.nominal) +
    '</div>' +
    (isClosed
      ? '<span class="tx-detail-badge">' + uiIcon('lock', 13) + ' Periode Tutup Buku (Read-Only)</span>'
      : '<span class="tx-detail-badge">' + escapeHtml(akunLabel) + '</span>') +
    '</div>' +
    '<div class="tx-detail-list">' +
    renderDetailRow('Tipe', tx.tipe) +
    renderDetailRow(
      tx.tipe === 'Transfer' ? 'Rute Akun' : tx.tipe === 'Pemasukkan' ? 'Ke Akun' : 'Dari Akun',
      akunLabel
    ) +
    renderDetailRow('Tanggal & Jam', formatFullDateTime(tx.tanggal_transaksi)) +
    renderDetailRow('Periode Budget', matchedPeriod?.nama_periode || null) +
    renderDetailRow(
      'Biaya Admin Terkait',
      linkedAdminTx ? formatRupiah(linkedAdminTx.nominal) : null
    ) +
    renderDetailRow('Tempat', tx.tempat) +
    renderDetailRow('Catatan', tx.catatan) +
    renderDetailRow('Goal Tabungan', goalName) +
    renderDetailRow('Tagihan / Cicilan', billName) +
    renderDetailRow('Dicatat Oleh', actorName) +
    '</div>' +
    (isClosed
      ? '<div class="neo-feedback is-warning">Periode sudah Tutup Buku. Transaksi tidak dapat diubah atau dihapus.</div>' +
        '<button type="button" class="neo-btn" data-role="close-bottom">Tutup</button>'
      : '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">' +
        '<button type="button" class="neo-btn" data-role="edit">' + uiIcon('edit', 16) + ' Edit</button>' +
        '<button type="button" class="neo-btn neo-btn-danger" data-role="delete">' + uiIcon('trash', 16) + ' Hapus</button>' +
        '</div>') +
    '</div>';

  document.body.appendChild(backdrop);

  const close = () => backdrop.remove();

  backdrop.querySelector('[data-role="close"]')?.addEventListener('click', close);
  backdrop.querySelector('[data-role="close-bottom"]')?.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  backdrop.querySelector('[data-role="edit"]')?.addEventListener('click', () => {
    close();
    openTransactionForm({
      mode: tx.tipe,
      editTx: tx,
      currentActorId,
      onSaved: onAfterMutate,
    });
  });

  backdrop.querySelector('[data-role="delete"]')?.addEventListener('click', async () => {
    const ok = await neoConfirm({
      title: 'Hapus Transaksi',
      message: `Hapus "${katName}" sebesar ${formatRupiah(tx.nominal)}?`,
      confirmLabel: 'Hapus',
      cancelLabel: 'Batal',
      danger: true,
    });
    if (!ok) return;

    await localSoftDelete('transaksi', tx.id_transaksi, currentActorId);
    if (linkedAdminTx) {
      await localSoftDelete('transaksi', linkedAdminTx.id_transaksi, currentActorId);
    }

    if (tx.id_detail_tagihan) {
      await localUpdate(
        'detail_tagihan_periode',
        tx.id_detail_tagihan,
        { is_paid: false, paid_at: null },
        currentActorId
      );
    }

    close();
    showNeoToast('Transaksi berhasil dihapus.', { type: 'success' });
    if (onAfterMutate) await onAfterMutate();
  });
}
