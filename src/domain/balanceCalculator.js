/**
 * Kalkulasi 3 Kelompok Saldo & Progres Goals Computed (v1.5)
 * Referensi: doc/prd-v1-5-money-manager-2.md Bagian 4.2 & 5.4
 */

export const ACTIVE_ACCOUNT_TYPES = new Set(['Rekening', 'Tunai', 'E-Wallet', 'Lainnya']);
export const SAVINGS_ACCOUNT_TYPE = 'Tabungan';
export const CREDIT_CARD_TYPE = 'Kartu Kredit';

/**
 * Formatter Rupiah konsisten (tanpa desimal).
 */
export function formatRupiah(value, { signed = false } = {}) {
  const num = Math.round(Number(value) || 0);
  const abs = Math.abs(num);
  const formatted = 'Rp ' + new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(abs);

  if (signed) {
    if (num > 0) return `+${formatted}`;
    if (num < 0) return `-${formatted}`;
  }
  return num < 0 ? `-${formatted}` : formatted;
}

/**
 * Menyaring akun yang boleh dilihat pengguna aktif (hormati is_private).
 */
export function filterVisibleAccounts(accounts = [], currentActorId = null) {
  return accounts.filter((akun) => {
    if (akun.is_deleted) return false;
    if (akun.is_private && currentActorId && akun.id_anggota !== currentActorId) {
      return false;
    }
    return true;
  });
}

/**
 * Menghitung saldo riil setiap akun dari:
 * saldo_awal + saldo_penyesuaian + pemasukan/transfer masuk - pengeluaran/transfer keluar.
 *
 * Catatan: Biaya admin sudah dicatat sebagai baris Pengeluaran terpisah
 * (dengan mutation_id sama), sehingga tidak perlu mengurangi kolom biaya_admin lagi.
 */
export function calculateAccountBalances(accounts = [], transactions = [], { currentActorId = null } = {}) {
  const visibleAccounts = filterVisibleAccounts(accounts, currentActorId);
  const balanceMap = new Map();

  for (const akun of visibleAccounts) {
    const baseSaldo = Number(akun.saldo_awal || 0) + Number(akun.saldo_penyesuaian || 0);
    balanceMap.set(akun.id_akun, baseSaldo);
  }

  for (const tx of transactions) {
    if (tx.is_deleted) continue;
    const nominal = Number(tx.nominal || 0);
    if (nominal === 0) continue;

    if (tx.tipe === 'Pemasukkan') {
      if (tx.id_akun_tujuan && balanceMap.has(tx.id_akun_tujuan)) {
        balanceMap.set(tx.id_akun_tujuan, balanceMap.get(tx.id_akun_tujuan) + nominal);
      }
    } else if (tx.tipe === 'Pengeluaran') {
      if (tx.id_akun_asal && balanceMap.has(tx.id_akun_asal)) {
        balanceMap.set(tx.id_akun_asal, balanceMap.get(tx.id_akun_asal) - nominal);
      }
    } else if (tx.tipe === 'Transfer') {
      if (tx.id_akun_asal && balanceMap.has(tx.id_akun_asal)) {
        balanceMap.set(tx.id_akun_asal, balanceMap.get(tx.id_akun_asal) - nominal);
      }
      if (tx.id_akun_tujuan && balanceMap.has(tx.id_akun_tujuan)) {
        balanceMap.set(tx.id_akun_tujuan, balanceMap.get(tx.id_akun_tujuan) + nominal);
      }
    }
  }

  return visibleAccounts.map((akun) => ({
    ...akun,
    saldo_terhitung: balanceMap.get(akun.id_akun) ?? 0,
  }));
}

/**
 * Mengelompokkan saldo menjadi 3 kelompok resmi PRD v1.5:
 * 1. Total Saldo Aktif (Hero Card Beranda)
 * 2. Total Saldo Tabungan
 * 3. Kartu Kredit
 */
export function groupBalances(accountsWithBalance = []) {
  const aktifAccounts = [];
  const tabunganAccounts = [];
  const kartuKreditAccounts = [];

  for (const akun of accountsWithBalance) {
    if (ACTIVE_ACCOUNT_TYPES.has(akun.jenis_akun)) {
      aktifAccounts.push(akun);
    } else if (akun.jenis_akun === SAVINGS_ACCOUNT_TYPE) {
      tabunganAccounts.push(akun);
    } else if (akun.jenis_akun === CREDIT_CARD_TYPE) {
      kartuKreditAccounts.push(akun);
    }
  }

  const TYPE_ORDER = { Rekening: 0, Tunai: 1, 'E-Wallet': 2, Lainnya: 3 };
  const sortByName = (a, b) =>
    String(a.nama_akun || '').localeCompare(String(b.nama_akun || ''), 'id', {
      sensitivity: 'base',
    });

  aktifAccounts.sort((a, b) => {
    const oa = TYPE_ORDER[a.jenis_akun] ?? 99;
    const ob = TYPE_ORDER[b.jenis_akun] ?? 99;
    if (oa !== ob) return oa - ob;
    return sortByName(a, b);
  });
  tabunganAccounts.sort(sortByName);
  kartuKreditAccounts.sort(sortByName);
  const sum = (list) => list.reduce((acc, item) => acc + Number(item.saldo_terhitung || 0), 0);

  return {
    totalSaldoAktif: sum(aktifAccounts),
    totalSaldoTabungan: sum(tabunganAccounts),
    totalKartuKredit: sum(kartuKreditAccounts),
    aktifAccounts,
    tabunganAccounts,
    kartuKreditAccounts,
  };
}

/**
 * Menghitung Pemasukkan & Pengeluaran bersih untuk sekumpulan transaksi (mini-panel Hero Card).
 * Transfer dikecualikan agar tidak menggelembungkan arus kas.
 */
export function calculateCashflowSummary(transactions = []) {
  let totalPemasukkan = 0;
  let totalPengeluaran = 0;

  for (const tx of transactions) {
    if (tx.is_deleted) continue;
    const nominal = Number(tx.nominal || 0);
    if (tx.tipe === 'Pemasukkan') totalPemasukkan += nominal;
    if (tx.tipe === 'Pengeluaran') totalPengeluaran += nominal;
  }

  return {
    totalPemasukkan,
    totalPengeluaran,
    selisih: totalPemasukkan - totalPengeluaran,
  };
}

/**
 * Menghitung progres Goals secara computed dari agregasi transaksi.id_goal (v1.5).
 * Mencegah selisih angka akibat Last-Write-Wins saat setoran offline bersamaan.
 */
export function calculateComputedGoals(goals = [], transactions = []) {
  const activeGoals = goals.filter((g) => !g.is_deleted);

  return activeGoals.map((goal) => {
    let deltaFromTransactions = 0;

    for (const tx of transactions) {
      if (tx.is_deleted || tx.id_goal !== goal.id_goal) continue;
      const nominal = Number(tx.nominal || 0);

      if (tx.tipe === 'Pemasukkan') {
        deltaFromTransactions += nominal;
      } else if (tx.tipe === 'Pengeluaran') {
        deltaFromTransactions -= nominal;
      } else if (tx.tipe === 'Transfer') {
        if (goal.id_akun_terkait && tx.id_akun_tujuan === goal.id_akun_terkait) {
          deltaFromTransactions += nominal;
        } else if (goal.id_akun_terkait && tx.id_akun_asal === goal.id_akun_terkait) {
          deltaFromTransactions -= nominal;
        } else {
          // Fallback bila goal belum ditautkan ke id_akun_terkait
          deltaFromTransactions += nominal;
        }
      }
    }

    const terkumpul = Math.max(0, deltaFromTransactions);
    const target = Number(goal.target_nominal || 0);
    const persen = target > 0 ? Math.min(100, Math.round((terkumpul / target) * 100)) : 0;
    const isReached = target > 0 && terkumpul >= target;

    return {
      ...goal,
      nominal_terkumpul_computed: terkumpul,
      persentase_progres: persen,
      is_tercapai_computed: isReached,
    };
  });
}

/**
 * Validasi v1.5: Total alokasi beberapa goal aktif pada 1 akun Tabungan
 * tidak boleh melebihi saldo riil akun tabungan tersebut.
 */
export function validateGoalAllocation(akunSaldo, goalsOnAccount = []) {
  const totalAlokasi = goalsOnAccount
    .filter((g) => !g.is_deleted && g.status !== 'Selesai')
    .reduce((acc, g) => acc + Number(g.nominal_terkumpul_computed ?? g.nominal_terkumpul ?? 0), 0);

  return {
    totalAlokasi,
    saldoAkun: Number(akunSaldo || 0),
    isValid: totalAlokasi <= Number(akunSaldo || 0),
    kelebihan: Math.max(0, totalAlokasi - Number(akunSaldo || 0)),
  };
}