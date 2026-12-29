import { supabase, isSupabaseConfigured, getCurrentSession } from '../platform/supabaseClient.js';
import {
  db,
  PRIMARY_KEY_MAP,
  CONFLICT_TABLES,
  MIRROR_TABLES,
  getLastSyncedAt,
  setLastSyncedAt,
} from './dexieClient.js';
import { getPendingOutboxItems } from './outboxQueue.js';
import {
  pushUpdateWithConflictCheck,
  applyResolvedConflictToLocal,
} from './conflictResolver.js';

let isSyncing = false;
let realtimeChannel = null;
let onlineHandler = null;

/**
 * Mengurutkan antrean outbox secara ketat:
 * 1. dependency_order (Level 1 -> 6)
 * 2. Di dalam kategori: parent_id === null lebih dulu
 * 3. Di dalam transaksi: induk (!parent_id_transaksi) lebih dulu
 * 4. created_at / outbox_id
 */
function sortOutboxStrictly(items) {
  return [...items].sort((a, b) => {
    if (a.dependency_order !== b.dependency_order) {
      return a.dependency_order - b.dependency_order;
    }

    if (a.table_name === 'kategori' && b.table_name === 'kategori') {
      const aIsChild = a.payload?.parent_id ? 1 : 0;
      const bIsChild = b.payload?.parent_id ? 1 : 0;
      if (aIsChild !== bIsChild) return aIsChild - bIsChild;
    }

    if (a.table_name === 'transaksi' && b.table_name === 'transaksi') {
      const aIsChild = a.payload?.parent_id_transaksi ? 1 : 0;
      const bIsChild = b.payload?.parent_id_transaksi ? 1 : 0;
      if (aIsChild !== bIsChild) return aIsChild - bIsChild;
    }

    if (a.created_at !== b.created_at) {
      return a.created_at.localeCompare(b.created_at);
    }

    return (a.outbox_id ?? 0) - (b.outbox_id ?? 0);
  });
}

/**
 * Mengirim satu item antrean sync_outbox ke Supabase.
 */
async function processOutboxItem(item) {
  const { outbox_id, table_name, record_id, operation, payload, expected_updated_at, actor_id } =
    item;
  const pkField = PRIMARY_KEY_MAP[table_name];

  if (!pkField) {
    throw new Error(`Tabel tidak dikenal di sync_outbox: ${table_name}`);
  }

  // Tandai sedang diproses
  await db.sync_outbox.update(outbox_id, { status: 'processing', last_error: null });

  if (operation === 'INSERT') {
    // Upsert idempotent memakai UUID dari klien agar retry tidak menduplikasi data
    const { data, error } = await supabase
      .from(table_name)
      .upsert(payload, { onConflict: pkField })
      .select()
      .single();

    if (error) throw error;

    if (data) {
      await db.table(table_name).put(data);
    }

    await db.sync_outbox.delete(outbox_id);
    return { status: 'applied', operation, table_name, record_id };
  }

  // UPDATE dan DELETE (soft delete) pada 4 tabel krusial WAJIB melewati RPC konflik
  if ((operation === 'UPDATE' || operation === 'DELETE') && CONFLICT_TABLES.has(table_name)) {
    const rpcPayload = operation === 'DELETE' ? { is_deleted: true } : payload;

    const result = await pushUpdateWithConflictCheck({
      tableName: table_name,
      recordId: record_id,
      expectedUpdatedAt: expected_updated_at,
      payload: rpcPayload,
      actorId: actor_id,
    });

    // Baik 'applied' maupun 'conflict', item sudah ditangani server -> hapus dari outbox
    await db.sync_outbox.delete(outbox_id);
    return { ...result, operation, table_name, record_id };
  }

  // UPDATE / DELETE pada tabel ringan (Last-Write-Wins berbasis updated_at server)
  const updatePayload = operation === 'DELETE' ? { is_deleted: true } : payload;
  const { data, error } = await supabase
    .from(table_name)
    .update(updatePayload)
    .eq(pkField, record_id)
    .select()
    .single();

  if (error) throw error;

  if (data) {
    await db.table(table_name).put(data);
  }

  await db.sync_outbox.delete(outbox_id);
  return { status: 'applied', operation, table_name, record_id };
}

/**
 * Push seluruh antrean sync_outbox ke Supabase.
 */
export async function flushSyncOutbox() {
  if (!isSupabaseConfigured() || !navigator.onLine) {
    return { pushed: 0, conflicts: 0, failed: 0, skipped: true };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { pushed: 0, conflicts: 0, failed: 0, skipped: true };
  }

  const rawPending = await getPendingOutboxItems();
  const pending = sortOutboxStrictly(rawPending);

  let pushed = 0;
  let conflicts = 0;
  let failed = 0;

  for (const item of pending) {
    try {
      const result = await processOutboxItem(item);
      if (result.status === 'conflict') {
        conflicts += 1;
      } else {
        pushed += 1;
      }
    } catch (err) {
      failed += 1;
      console.error(`[Sync] Gagal push ${item.table_name}#${item.record_id}:`, err);
      await db.sync_outbox.update(item.outbox_id, {
        status: 'failed',
        retry_count: (item.retry_count ?? 0) + 1,
        last_error: err?.message || String(err),
      });
    }
  }

  return { pushed, conflicts, failed, skipped: false };
}

/**
 * Pull delta bertahap untuk satu tabel berdasarkan watermark `last_synced_at`.
 * PENTING: Jangan filter is_deleted = false agar soft delete dari pasangan ikut terunduh.
 */
export async function pullTableDelta(tableName) {
  const lastSyncedAt = await getLastSyncedAt(tableName);

  const { data, error } = await supabase
    .from(tableName)
    .select('*')
    .gt('updated_at', lastSyncedAt)
    .order('updated_at', { ascending: true });

  if (error) {
    throw error;
  }

  if (!data || data.length === 0) {
    return 0;
  }

  if (tableName === 'sync_conflicts') {
    for (const row of data) {
      if (row.status === 'resolved') {
        // Force overwrite lokal meskipun updated_at record lama tidak berubah
        await applyResolvedConflictToLocal(row);
      } else {
        await db.sync_conflicts.put(row);
      }
    }
  } else {
    await db.table(tableName).bulkPut(data);
  }

  const newestUpdatedAt = data[data.length - 1].updated_at;
  if (newestUpdatedAt) {
    await setLastSyncedAt(tableName, newestUpdatedAt);
  }

  return data.length;
}

/**
 * Pull delta untuk seluruh 14 tabel cermin sesuai urutan dependensi.
 */
export async function pullAllDeltas() {
  if (!isSupabaseConfigured() || !navigator.onLine) {
    return { pulled: 0, skipped: true };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { pulled: 0, skipped: true };
  }

  let pulled = 0;
  for (const tableName of MIRROR_TABLES) {
    try {
      const count = await pullTableDelta(tableName);
      pulled += count;
    } catch (err) {
      console.error(`[Sync] Gagal pull tabel ${tableName}:`, err);
    }
  }

  return { pulled, skipped: false };
}

/**
 * Siklus sinkronisasi penuh: Push dulu (kirim mutasi lokal), lalu Pull delta terbaru.
 */
export async function syncAll() {
  if (isSyncing) {
    return { skipped: true, reason: 'already_syncing' };
  }

  isSyncing = true;
  try {
    const pushResult = await flushSyncOutbox();
    const pullResult = await pullAllDeltas();
    return {
      skipped: false,
      push: pushResult,
      pull: pullResult,
      syncedAt: new Date().toISOString(),
    };
  } finally {
    isSyncing = false;
  }
}

/**
 * Mengaktifkan listener Supabase Realtime & event 'online' browser.
 * Callback opsional dipakai UI untuk me-refresh badge konflik atau tampilan halaman.
 */
export function startRealtimeListeners({ onConflictChange, onDataChange } = {}) {
  stopRealtimeListeners();

  onlineHandler = () => {
    syncAll().then((res) => {
      if (!res?.skipped && onDataChange) {
        onDataChange({ source: 'online_sync', result: res });
      }
    });
  };
  window.addEventListener('online', onlineHandler);

  if (!isSupabaseConfigured()) {
    return;
  }

  const realtimeTables = [
    'sync_conflicts',
    'transaksi',
    'budget_bulanan',
    'detail_tagihan_periode',
    'akun_keuangan',
  ];

  const channel = supabase.channel('mm2-realtime-sync');

  for (const tableName of realtimeTables) {
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: tableName },
      async (change) => {
        const record = change.new;
        if (!record || typeof record !== 'object') return;

        if (tableName === 'sync_conflicts') {
          if (record.status === 'resolved') {
            await applyResolvedConflictToLocal(record);
          } else {
            await db.sync_conflicts.put(record);
          }
          if (onConflictChange) onConflictChange(record);
          if (onDataChange) onDataChange({ source: 'realtime', table: tableName, record });
          return;
        }

        await db.table(tableName).put(record);
        if (onDataChange) onDataChange({ source: 'realtime', table: tableName, record });
      }
    );
  }

  realtimeChannel = channel.subscribe();
}

/**
 * Membersihkan listener Realtime dan event 'online'.
 */
export function stopRealtimeListeners() {
  if (onlineHandler) {
    window.removeEventListener('online', onlineHandler);
    onlineHandler = null;
  }
  if (realtimeChannel) {
    supabase.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
}

export function getIsSyncing() {
  return isSyncing;
}