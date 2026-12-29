import { db } from '../../db/dexieClient.js';
import { resolveSyncConflict } from '../../db/conflictResolver.js';
import { formatRupiah } from '../../domain/balanceCalculator.js';

const TABLE_LABELS = {
  transaksi: 'Transaksi',
  budget_bulanan: 'Budget Bulanan',
  detail_tagihan_periode: 'Status Tagihan',
  akun_keuangan: 'Akun Keuangan',
};

const FIELD_LABELS = {
  nominal: 'Nominal',
  nominal_budget_input: 'Budget Input',
  nominal_override: 'Nominal Override',
  saldo_awal: 'Saldo Awal',
  saldo_penyesuaian: 'Saldo Penyesuaian',
  catatan: 'Catatan',
  tempat: 'Tempat',
  nama_akun: 'Nama Akun',
  is_paid: 'Status Lunas',
  is_ditunda: 'Status Tunda',
  status_aktif: 'Status Aktif',
  is_deleted: 'Dihapus (Soft Delete)',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFieldValue(key, value) {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (['nominal', 'nominal_budget_input', 'nominal_override', 'saldo_awal', 'saldo_penyesuaian'].includes(key)) {
    return formatRupiah(value);
  }
  return escapeHtml(value);
}

function buildDiffRows(existing = {}, incoming = {}) {
  const keys = Object.keys(FIELD_LABELS).filter((k) => k in existing || k in incoming);
  const changed = keys.filter((k) => {
    const a = k in existing ? existing[k] : undefined;
    const b = k in incoming ? incoming[k] : undefined;
    return b !== undefined && JSON.stringify(a) !== JSON.stringify(b);
  });
  return changed.length > 0 ? changed : keys.slice(0, 4);
}

function renderSnapshotList(keys, primaryObj = {}, fallbackObj = {}) {
  return keys
    .map((key) => {
      const val = key in primaryObj ? primaryObj[key] : fallbackObj[key];
      return `
        <div style="display:flex; justify-content:space-between; gap:12px; font-size:0.8125rem;">
          <span class="meta-text">${FIELD_LABELS[key] || key}</span>
          <strong class="tabular-nums" style="text-align:right;">${formatFieldValue(key, val)}</strong>
        </div>
      `;
    })
    .join('');
}

/**
 * Membuka modal resolusi konflik dua arah untuk satu baris `sync_conflicts`.
 * @param {object} conflictRow - Baris dari tabel lokal sync_conflicts
 * @param {object} options
 * @param {string|null} options.currentActorId - id_anggota pengguna aktif
 * @param {Function} options.onResolved - Callback setelah konflik selesai
 * @param {Function} options.onClose - Callback saat modal ditutup
 */
export async function openConflictModal(
  conflictRow,
  { currentActorId = null, onResolved, onClose } = {}
) {
  if (!conflictRow) return;

  const existing = conflictRow.value_existing || {};
  const incoming = conflictRow.value_incoming || {};
  const diffKeys = buildDiffRows(existing, incoming);

  // Cari nama pengirim perubahan baru (bila tersedia di cache lokal)
  let incomingActorName = 'Pasangan';
  if (incoming._actor_id) {
    const actor = await db.anggota_keluarga.get(incoming._actor_id);
    if (actor?.nama) incomingActorName = actor.nama;
  }

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-label="Konfirmasi Konflik Data">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
        <div>
          <h2 class="page-title" style="font-size:1.125rem;">Konflik Sinkronisasi</h2>
          <p class="meta-text" style="margin:4px 0 0;">
            Tabel: <strong>${escapeHtml(TABLE_LABELS[conflictRow.table_name] || conflictRow.table_name)}</strong>
          </p>
        </div>
        <button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">&times;</button>
      </div>

      <p class="meta-text" style="margin:0; line-height:1.5;">
        Data ini berubah di dua perangkat sebelum sempat tersinkronisasi. Pilih versi yang ingin digunakan sebagai data akhir:
      </p>

      <div class="conflict-compare">
        <div class="conflict-option">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:0.875rem;">Nilai di Database [C]</strong>
            <span class="meta-text tabular-nums">${formatDateTime(existing.updated_at)}</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:6px; margin:4px 0;">
            ${renderSnapshotList(diffKeys, existing, existing)}
          </div>
          <button type="button" class="neo-btn neo-btn-amber" data-choice="existing">
            Gunakan Nilai Ini
          </button>
        </div>

        <div class="conflict-option">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:0.875rem;">Nilai Kiriman Baru [D] • ${escapeHtml(incomingActorName)}</strong>
            <span class="meta-text tabular-nums">${formatDateTime(incoming._incoming_at)}</span>
          </div>
          <div style="display:flex; flex-direction:column; gap:6px; margin:4px 0;">
            ${renderSnapshotList(diffKeys, incoming, existing)}
          </div>
          <button type="button" class="neo-btn neo-btn-amber" data-choice="incoming">
            Gunakan Nilai Ini
          </button>
        </div>
      </div>

      <div data-role="status" class="meta-text" style="text-align:center; min-height:18px;"></div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const statusEl = backdrop.querySelector('[data-role="status"]');
  const closeBtn = backdrop.querySelector('[data-role="close"]');
  const choiceButtons = Array.from(backdrop.querySelectorAll('[data-choice]'));

  function close() {
    backdrop.remove();
    if (onClose) onClose();
  }

  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  for (const btn of choiceButtons) {
    btn.addEventListener('click', async () => {
      const choice = btn.dataset.choice;
      choiceButtons.forEach((b) => (b.disabled = true));
      statusEl.textContent = 'Menyimpan pilihan ke server...';

      try {
        const result = await resolveSyncConflict(conflictRow.id_conflict, choice, currentActorId);
        if (result.status === 'already_resolved') {
          statusEl.textContent = 'Konflik ini sudah diselesaikan lebih dulu oleh pasangan. Data lokal diperbarui.';
        } else {
          statusEl.textContent = 'Konflik selesai. Kedua perangkat akan disinkronkan.';
        }

        if (onResolved) await onResolved(result);
        setTimeout(close, 650);
      } catch (err) {
        console.error('[ConflictModal] Gagal menyelesaikan konflik:', err);
        statusEl.textContent = `Gagal menyimpan: ${err?.message || 'Cek koneksi internet.'}`;
        choiceButtons.forEach((b) => (b.disabled = false));
      }
    });
  }
}