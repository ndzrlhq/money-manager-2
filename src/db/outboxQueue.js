import db, { DEPENDENCY_ORDER, PRIMARY_KEY_MAP } from './dexieClient.js';

/**
 * Generator UUID v4 di sisi klien untuk menjamin idempotency saat push ulang.
 */
export function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function assertValidTable(tableName) {
  const pkField = PRIMARY_KEY_MAP[tableName];
  if (!pkField) {
    throw new Error(`[Outbox] Tabel '${tableName}' tidak terdaftar di PRIMARY_KEY_MAP.`);
  }
  return pkField;
}

/**
 * INSERT lokal-first + catat ke sync_outbox secara atomik.
 */
export async function localInsert(tableName, data, actorId = null) {
  const pkField = assertValidTable(tableName);
  const nowIso = new Date().toISOString();
  const recordId = data[pkField] || generateUUID();

  const record = {
    ...data,
    [pkField]: recordId,
    created_at: data.created_at || nowIso,
    updated_at: data.updated_at || nowIso,
    is_deleted: data.is_deleted ?? false,
  };

  const outboxEntry = {
    table_name: tableName,
    record_id: recordId,
    operation: 'INSERT',
    payload: record,
    expected_updated_at: null,
    actor_id: actorId,
    dependency_order: DEPENDENCY_ORDER[tableName] ?? 99,
    status: 'queued',
    retry_count: 0,
    last_error: null,
    created_at: nowIso,
  };

  await db.transaction('rw', db.table(tableName), db.sync_outbox, async () => {
    await db.table(tableName).put(record);
    await db.sync_outbox.add(outboxEntry);
  });

  return record;
}

/**
 * UPDATE lokal-first + catat expected_updated_at ke sync_outbox.
 */
export async function localUpdate(tableName, recordId, changes, actorId = null) {
  const pkField = assertValidTable(tableName);
  const nowIso = new Date().toISOString();
  let updatedRecord = null;

  await db.transaction('rw', db.table(tableName), db.sync_outbox, async () => {
    const existing = await db.table(tableName).get(recordId);
    if (!existing) {
      throw new Error(`[Outbox] Data ${tableName} dengan ID '${recordId}' tidak ditemukan di lokal.`);
    }

    // Simpan updated_at terakhir dari server sebelum ditimpa perubahan lokal
    const expectedUpdatedAt = existing.updated_at ?? null;
    const cleanChanges = { ...changes };
    delete cleanChanges[pkField];

    updatedRecord = {
      ...existing,
      ...cleanChanges,
      [pkField]: recordId,
      updated_at: nowIso,
    };

    const outboxEntry = {
      table_name: tableName,
      record_id: recordId,
      operation: 'UPDATE',
      payload: cleanChanges,
      expected_updated_at: expectedUpdatedAt,
      actor_id: actorId,
      dependency_order: DEPENDENCY_ORDER[tableName] ?? 99,
      status: 'queued',
      retry_count: 0,
      last_error: null,
      created_at: nowIso,
    };

    await db.table(tableName).put(updatedRecord);
    await db.sync_outbox.add(outboxEntry);
  });

  return updatedRecord;
}

/**
 * SOFT DELETE lokal-first (is_deleted = true).
 * Pada 4 tabel krusial, syncEngine akan mengirim ini via RPC konflik dua arah.
 */
export async function localSoftDelete(tableName, recordId, actorId = null) {
  const pkField = assertValidTable(tableName);
  const nowIso = new Date().toISOString();
  let deletedRecord = null;

  await db.transaction('rw', db.table(tableName), db.sync_outbox, async () => {
    const existing = await db.table(tableName).get(recordId);
    if (!existing) {
      throw new Error(`[Outbox] Data ${tableName} dengan ID '${recordId}' tidak ditemukan di lokal.`);
    }

    const expectedUpdatedAt = existing.updated_at ?? null;
    const payload = { is_deleted: true };

    deletedRecord = {
      ...existing,
      is_deleted: true,
      updated_at: nowIso,
      [pkField]: recordId,
    };

    const outboxEntry = {
      table_name: tableName,
      record_id: recordId,
      operation: 'DELETE',
      payload,
      expected_updated_at: expectedUpdatedAt,
      actor_id: actorId,
      dependency_order: DEPENDENCY_ORDER[tableName] ?? 99,
      status: 'queued',
      retry_count: 0,
      last_error: null,
      created_at: nowIso,
    };

    await db.table(tableName).put(deletedRecord);
    await db.sync_outbox.add(outboxEntry);
  });

  return deletedRecord;
}

/**
 * Mengambil antrean outbox yang siap dikirim (status 'queued' atau 'failed'),
 * diurutkan berdasarkan dependency_order lalu waktu pembuatan (created_at).
 */
export async function getPendingOutboxItems() {
  const items = await db.sync_outbox
    .filter((item) => item.status === 'queued' || item.status === 'failed')
    .toArray();

  return items.sort((a, b) => {
    if (a.dependency_order !== b.dependency_order) {
      return a.dependency_order - b.dependency_order;
    }
    if (a.created_at !== b.created_at) {
      return a.created_at.localeCompare(b.created_at);
    }
    return (a.outbox_id ?? 0) - (b.outbox_id ?? 0);
  });
}

/**
 * Menghitung jumlah item antrean yang belum terkirim ke server.
 */
export async function getOutboxCount() {
  return db.sync_outbox
    .filter((item) => item.status === 'queued' || item.status === 'failed')
    .count();
}