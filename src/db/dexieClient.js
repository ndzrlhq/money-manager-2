import Dexie from 'dexie';

export const DB_NAME = 'money_manager_2_v1_5';

/**
 * Pemetaan Primary Key untuk seluruh 14 mirror tables (sesuai schema_v1.5.sql).
 */
export const PRIMARY_KEY_MAP = {
  anggota_keluarga: 'id_anggota',
  akun_keuangan: 'id_akun',
  kategori: 'id_kategori',
  periode_budget: 'id_periode',
  budget_bulanan: 'id_budget',
  tagihan_cicilan: 'id_tagihan',
  detail_tagihan_periode: 'id_detail_tagihan',
  estimasi_pemasukkan: 'id_pemasukkan',
  goals_tabungan: 'id_goal',
  transaksi: 'id_transaksi',
  agenda_maintenance: 'id_agenda',
  groceries: 'id_item',
  link_penting: 'id_link',
  sync_conflicts: 'id_conflict',
};

/**
 * Urutan dependensi push sync_outbox (architecture-v1-5.md Bagian 3.1).
 * Induk wajib diproses sebelum anak agar Foreign Key di PostgreSQL selalu valid.
 */
export const DEPENDENCY_ORDER = {
  anggota_keluarga: 1,
  akun_keuangan: 2,
  kategori: 2, // parent_id === null diproses lebih dulu di dalam Level 2
  periode_budget: 3,
  budget_bulanan: 4,
  tagihan_cicilan: 4,
  estimasi_pemasukkan: 4,
  goals_tabungan: 4,
  detail_tagihan_periode: 5,
  transaksi: 5, // induk diproses lebih dulu sebelum parent_id_transaksi
  agenda_maintenance: 6,
  groceries: 6,
  link_penting: 6,
  sync_conflicts: 7,
};

/**
 * 4 tabel krusial yang wajib melewati RPC konfirmasi konflik dua arah
 * untuk operasi UPDATE maupun DELETE (soft delete).
 */
export const CONFLICT_TABLES = new Set([
  'transaksi',
  'budget_bulanan',
  'detail_tagihan_periode',
  'akun_keuangan',
]);

/**
 * Urutan tabel untuk pull sync bertahap (selaras dengan DEPENDENCY_ORDER).
 */
export const MIRROR_TABLES = Object.keys(PRIMARY_KEY_MAP);

export const db = new Dexie(DB_NAME);

db.version(1).stores({
  // 14 Mirror Tables (identik dengan schema_v1.5.sql)
  anggota_keluarga: 'id_anggota, auth_user_id, email, updated_at',
  akun_keuangan: 'id_akun, id_anggota, jenis_akun, updated_at',
  kategori: 'id_kategori, parent_id, tipe, updated_at',
  periode_budget: 'id_periode, kode_bulan_tahun, is_closed, updated_at',
  budget_bulanan: 'id_budget, [id_periode+id_kategori_utama], id_periode, id_kategori_utama, updated_at',
  tagihan_cicilan: 'id_tagihan, id_kategori, id_anggota, updated_at',
  detail_tagihan_periode: 'id_detail_tagihan, [id_tagihan+id_periode], id_tagihan, id_periode, updated_at',
  estimasi_pemasukkan: 'id_pemasukkan, id_periode, id_kategori, id_anggota, updated_at',
  goals_tabungan: 'id_goal, id_akun_terkait, status, updated_at',
  transaksi:
    'id_transaksi, parent_id_transaksi, tanggal_transaksi, id_periode, id_akun_asal, id_akun_tujuan, id_kategori, id_anggota, id_tagihan, id_detail_tagihan, id_goal, mutation_id, updated_at',
  agenda_maintenance: 'id_agenda, tgl_jatuh_tempo, id_kategori, id_transaksi, updated_at',
  groceries: 'id_item, id_kategori, updated_at',
  link_penting: 'id_link, id_anggota, updated_at',
  sync_conflicts: 'id_conflict, table_name, record_id, status, updated_at',

  // 2 Tabel Sistem Lokal
  sync_outbox: '++outbox_id, table_name, record_id, status, dependency_order, created_at',
  sync_meta: 'table_name, last_synced_at',
});

/**
 * Helper kecil untuk mengambil semua baris aktif (belum soft-deleted) dari tabel lokal.
 */
export async function getActiveRows(tableName) {
  return db.table(tableName).filter((row) => !row.is_deleted).toArray();
}

/**
 * Helper kecil untuk mengambil watermark sinkronisasi terakhir suatu tabel.
 */
export async function getLastSyncedAt(tableName) {
  const meta = await db.sync_meta.get(tableName);
  return meta?.last_synced_at ?? '1970-01-01T00:00:00.000Z';
}

/**
 * Helper untuk memperbarui watermark sinkronisasi terakhir suatu tabel.
 */
export async function setLastSyncedAt(tableName, isoTimestamp) {
  await db.sync_meta.put({
    table_name: tableName,
    last_synced_at: isoTimestamp,
  });
}

export default db;