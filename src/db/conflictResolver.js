import { supabase } from '../platform/supabaseClient.js';
import { db, PRIMARY_KEY_MAP } from './dexieClient.js';

/**
 * Mengirim UPDATE atau DELETE (soft delete) pada 4 tabel krusial melalui RPC
 * optimistik `sync_update_with_conflict_check`.
 *
 * Mengembalikan:
 * - { status: 'applied', data: <row> }
 * - { status: 'conflict', conflict_id, table_name, record_id, existing, incoming }
 */
export async function pushUpdateWithConflictCheck({
  tableName,
  recordId,
  expectedUpdatedAt,
  payload,
  actorId = null,
}) {
  const { data, error } = await supabase.rpc('sync_update_with_conflict_check', {
    p_table_name: tableName,
    p_record_id: recordId,
    p_expected_updated_at: expectedUpdatedAt ?? null,
    p_payload: payload,
    p_actor_id: actorId,
  });

  if (error) {
    throw error;
  }

  if (data?.status === 'applied' && data?.data) {
    // Perbarui baris lokal dengan updated_at terbaru dari server
    await db.table(tableName).put(data.data);
  } else if (data?.status === 'conflict' && data?.conflict_id) {
    // Tarik / simpan baris konflik ke IndexedDB agar modal konfirmasi langsung muncul
    await db.sync_conflicts.put({
      id_conflict: data.conflict_id,
      table_name: data.table_name || tableName,
      record_id: data.record_id || recordId,
      value_existing: data.existing,
      value_incoming: data.incoming,
      status: 'pending',
      chosen_option: null,
      resolved_by: null,
      resolved_at: null,
      updated_at: new Date().toISOString(),
      is_deleted: false,
    });
  }

  return data;
}

/**
 * Menimpa baris target di IndexedDB secara paksa berdasarkan hasil resolusi konflik
 * (dipakai saat menerima respons RPC maupun event Realtime UPDATE `sync_conflicts`).
 */
export async function applyResolvedConflictToLocal(conflictRow, resolvedData = null) {
  if (!conflictRow) return null;

  const tableName = conflictRow.table_name;
  const recordId = conflictRow.record_id;
  const pkField = PRIMARY_KEY_MAP[tableName];

  if (!tableName || !pkField) return null;

  const chosenOption = conflictRow.chosen_option;
  const winningRecord =
    resolvedData ??
    (chosenOption === 'existing'
      ? conflictRow.value_existing
      : conflictRow.value_incoming);

  if (winningRecord && typeof winningRecord === 'object') {
    const cleanRecord = { ...winningRecord };
    // Bersihkan metadata sementara RPC (_actor_id, _incoming_at) bila berasal dari value_incoming
    delete cleanRecord._actor_id;
    delete cleanRecord._incoming_at;

    // Pastikan primary key selalu terisi saat menimpa lokal
    if (!cleanRecord[pkField] && recordId) {
      cleanRecord[pkField] = recordId;
    }

    await db.table(tableName).put(cleanRecord);
  }

  // Simpan status konflik terbaru ('resolved') di IndexedDB
  await db.sync_conflicts.put({
    ...conflictRow,
    status: 'resolved',
    is_deleted: conflictRow.is_deleted ?? false,
  });

  return winningRecord;
}

/**
 * Memanggil RPC atomik `resolve_sync_conflict` saat Zirul atau Syahla memilih nilai.
 * @param {string} conflictId - UUID konflik pada sync_conflicts
 * @param {'existing' | 'incoming'} chosenOption - Pilihan pemenang
 * @param {string | null} resolvedBy - id_anggota pemilih (opsional, fallback auth.uid() di server)
 */
export async function resolveSyncConflict(conflictId, chosenOption, resolvedBy = null) {
  if (chosenOption !== 'existing' && chosenOption !== 'incoming') {
    throw new Error("chosenOption harus bernilai 'existing' atau 'incoming'.");
  }

  const localConflict = await db.sync_conflicts.get(conflictId);

  const { data, error } = await supabase.rpc('resolve_sync_conflict', {
    p_conflict_id: conflictId,
    p_chosen_option: chosenOption,
    p_resolved_by: resolvedBy,
  });

  if (error) {
    throw error;
  }

  const mergedConflictRow = {
    ...(localConflict || {}),
    id_conflict: data.conflict_id || conflictId,
    table_name: data.table_name || localConflict?.table_name,
    record_id: data.record_id || localConflict?.record_id,
    chosen_option: data.chosen_option || chosenOption,
    resolved_by: data.resolved_by ?? resolvedBy ?? null,
    resolved_at: data.resolved_at || new Date().toISOString(),
    status: 'resolved',
    updated_at: data.resolved_at || new Date().toISOString(),
    is_deleted: false,
  };

  if (data.status === 'resolved' || data.status === 'already_resolved') {
    await applyResolvedConflictToLocal(mergedConflictRow, data.data);
  }

  return data;
}

/**
 * Mengambil seluruh daftar konflik yang masih menunggu keputusan ('pending').
 */
export async function getPendingConflicts() {
  return db.sync_conflicts
    .filter((row) => row.status === 'pending' && !row.is_deleted)
    .toArray();
}

/**
 * Menghitung jumlah konflik aktif untuk badge indikator di Beranda & Lainnya.
 */
export async function getPendingConflictCount() {
  return db.sync_conflicts
    .filter((row) => row.status === 'pending' && !row.is_deleted)
    .count();
}