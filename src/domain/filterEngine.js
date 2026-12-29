/**
 * Multi-Select Filter Chips (OR intra-dimensi, AND antar-dimensi)
 * & Penyaring Quick-Pick Buttons (v1.5)
 * Referensi: doc/prd-v1-5-money-manager-2.md Bagian 4.2 & 5.2
 */

import { ACTIVE_ACCOUNT_TYPES } from './balanceCalculator.js';

/**
 * Membuat state filter kosong (= "Semua").
 */
export function createEmptyFilterState() {
  return {
    owners: new Set(),       // berisi id_anggota yang dipilih
    accountTypes: new Set(), // berisi 'Rekening' | 'Tunai' | 'E-Wallet' | 'Lainnya'
  };
}

/**
 * Mengecek apakah filter sedang dalam kondisi "Semua" (tidak ada chip aktif).
 */
export function isFilterAll(filterState) {
  return (
    (!filterState?.owners || filterState.owners.size === 0) &&
    (!filterState?.accountTypes || filterState.accountTypes.size === 0)
  );
}

/**
 * Toggle pilihan chip secara multi-select.
 * Mengetuk 'all' menghapus seluruh pilihan.
 */
export function toggleFilterChip(filterState, dimension, value) {
  const next = {
    owners: new Set(filterState?.owners || []),
    accountTypes: new Set(filterState?.accountTypes || []),
  };

  if (dimension === 'all') {
    next.owners.clear();
    next.accountTypes.clear();
    return next;
  }

  if (dimension === 'owner' && next.owners) {
    if (next.owners.has(value)) next.owners.delete(value);
    else next.owners.add(value);
  } else if (dimension === 'accountType' && next.accountTypes) {
    if (next.accountTypes.has(value)) next.accountTypes.delete(value);
    else next.accountTypes.add(value);
  }

  return next;
}

/**
 * Menyaring daftar Akun Aktif (tidak mencampur Tabungan & Kartu Kredit).
 * Logika: OR di dalam owners, OR di dalam accountTypes, AND antar kedua dimensi.
 */
export function filterActiveAccountsByChips(accounts = [], filterState) {
  const hasOwners = filterState?.owners?.size > 0;
  const hasTypes = filterState?.accountTypes?.size > 0;

  return accounts.filter((akun) => {
    if (akun.is_deleted || !ACTIVE_ACCOUNT_TYPES.has(akun.jenis_akun)) return false;

    const ownerMatch = !hasOwners || filterState.owners.has(akun.id_anggota);
    const typeMatch = !hasTypes || filterState.accountTypes.has(akun.jenis_akun);

    return ownerMatch && typeMatch;
  });
}

/**
 * Menyaring daftar Transaksi berdasarkan akun yang lolos Filter Chips.
 * Transaksi lolos bila id_akun_asal ATAU id_akun_tujuan termasuk dalam allowedAccountIds.
 */
export function filterTransactionsByChips(transactions = [], allowedAccountIds, filterState) {
  if (isFilterAll(filterState)) {
    return transactions.filter((tx) => !tx.is_deleted);
  }

  const allowedSet = allowedAccountIds instanceof Set ? allowedAccountIds : new Set(allowedAccountIds);

  return transactions.filter((tx) => {
    if (tx.is_deleted) return false;
    const matchAsal = tx.id_akun_asal && allowedSet.has(tx.id_akun_asal);
    const matchTujuan = tx.id_akun_tujuan && allowedSet.has(tx.id_akun_tujuan);
    return Boolean(matchAsal || matchTujuan);
  });
}

/**
 * Menyaring panel "Akan Jatuh Tempo" berdasarkan dimensi Pemilik (owners).
 */
export function filterUpcomingBillsByChips(upcomingBills = [], filterState) {
  if (!filterState?.owners || filterState.owners.size === 0) {
    return upcomingBills;
  }
  return upcomingBills.filter((item) => !item.id_anggota || filterState.owners.has(item.id_anggota));
}

/**
 * Menyaring Quick-Pick Buttons (pin_akun, pin_kategori, pin_tempat) pada anggota_keluarga.
 * Otomatis menyembunyikan item terhapus, non-aktif, atau akun is_private milik pasangan.
 */
export function filterValidQuickPicks(member, { accounts = [], categories = [], currentActorId = null } = {}) {
  const pinAkunIds = Array.isArray(member?.pin_akun) ? member.pin_akun : [];
  const pinKategoriIds = Array.isArray(member?.pin_kategori) ? member.pin_kategori : [];
  const pinTempatList = Array.isArray(member?.pin_tempat) ? member.pin_tempat : [];

  const accountMap = new Map(accounts.map((a) => [a.id_akun, a]));
  const categoryMap = new Map(categories.map((c) => [c.id_kategori, c]));

  const validAccounts = pinAkunIds
    .map((id) => accountMap.get(id))
    .filter((akun) => {
      if (!akun || akun.is_deleted || akun.status_aktif === false) return false;
      if (akun.is_private && currentActorId && akun.id_anggota !== currentActorId) return false;
      return true;
    });

  const validCategories = pinKategoriIds
    .map((id) => categoryMap.get(id))
    .filter((kat) => kat && !kat.is_deleted && kat.status_app !== 'Non Aktif');

  const validTempat = pinTempatList.filter((t) => typeof t === 'string' && t.trim().length > 0);

  return {
    accounts: validAccounts,
    categories: validCategories,
    tempat: validTempat,
  };
}