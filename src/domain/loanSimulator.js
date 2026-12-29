/**
 * Kalkulator Simulasi Cicilan / KPR (Client-Only, Tanpa Simpan DB) v1.5
 * Referensi: doc/prd-v1-5-money-manager-2.md Bagian 5.4
 */

export function simulateLoan({
  hargaPokok = 0,
  dp = 0,
  tenorBulan = 12,
  bungaTahunanPersen = 0,
  metode = 'Anuitas', // 'Flat' | 'Anuitas'
}) {
  const pokokPinjaman = Math.max(0, Number(hargaPokok || 0) - Number(dp || 0));
  const tenor = Math.max(1, Math.round(Number(tenorBulan || 1)));
  const bungaTahunan = Math.max(0, Number(bungaTahunanPersen || 0));
  const rBulanan = bungaTahunan / 100 / 12;

  let cicilanBulanan = 0;
  let totalPembayaran = 0;

  if (metode === 'Flat') {
    const pokokPerBulan = pokokPinjaman / tenor;
    const bungaPerBulan = pokokPinjaman * rBulanan;
    cicilanBulanan = pokokPerBulan + bungaPerBulan;
    totalPembayaran = cicilanBulanan * tenor;
  } else {
    // Metode Anuitas (bunga efektif)
    if (rBulanan === 0) {
      cicilanBulanan = pokokPinjaman / tenor;
    } else {
      const factor = Math.pow(1 + rBulanan, tenor);
      cicilanBulanan = (pokokPinjaman * (rBulanan * factor)) / (factor - 1);
    }
    totalPembayaran = cicilanBulanan * tenor;
  }

  return {
    metode,
    pokokPinjaman,
    tenorBulan: tenor,
    bungaTahunanPersen: bungaTahunan,
    cicilanBulanan: Math.round(cicilanBulanan),
    totalPembayaran: Math.round(totalPembayaran),
    totalBunga: Math.round(Math.max(0, totalPembayaran - pokokPinjaman)),
  };
}

/**
 * Evaluasi rasionalitas cicilan baru terhadap budget rumah tangga (IndexedDB).
 */
export function evaluateLoanRationality({
  cicilanBaru = 0,
  estimasiPemasukkan = 0,
  grandTotalBudget = 0,
  totalCicilanAktif = 0,
}) {
  const income = Number(estimasiPemasukkan || 0);
  const budget = Number(grandTotalBudget || 0);
  const cicilanTotal = Number(totalCicilanAktif || 0) + Number(cicilanBaru || 0);

  const rasioCicilanPersen = income > 0 ? Math.round((cicilanTotal / income) * 100) : 0;
  const headroomBulanan = income - budget - Number(cicilanBaru || 0);

  let status = 'Rasional';
  if (headroomBulanan < 0 || rasioCicilanPersen > 40) {
    status = 'Berisiko Defisit';
  } else if (rasioCicilanPersen > 30) {
    status = 'Ketat';
  }

  return {
    cicilanTotal,
    rasioCicilanPersen,
    headroomBulanan,
    status,
  };
}