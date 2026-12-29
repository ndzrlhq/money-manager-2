/**
 * Kalkulasi Spending Heatmap (Kalender Belanja) v1.5
 * Referensi: doc/prd-v1-5-money-manager-2.md Bagian 5.1
 */

import { toLocalYmd } from './budgetEngine.js';

/**
 * Menghitung grid harian & level warna (0..4) untuk satu bulan tertentu.
 * @param {object} params
 * @param {number} params.year - Contoh: 2026
 * @param {number} params.monthIndex - 0..11 (11 = Desember)
 * @param {Array} params.transactions - Daftar transaksi yang sudah lolos filter chips
 * @param {boolean} params.includeBills - Default false (kecualikan id_tagihan !== null)
 */
export function calculateMonthlyHeatmap({
  year,
  monthIndex,
  transactions = [],
  includeBills = false,
}) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const targetPrefix =
    String(year) + '-' + String(monthIndex + 1).padStart(2, '0') + '-';

  const dailyTotals = new Map();

  for (const tx of transactions) {
    if (tx.is_deleted || tx.tipe !== 'Pengeluaran') continue;
    if (!includeBills && tx.id_tagihan) continue;

    const localYmd = toLocalYmd(tx.tanggal_transaksi);
    if (!localYmd.startsWith(targetPrefix)) continue;

    const prev = dailyTotals.get(localYmd) ?? 0;
    dailyTotals.set(localYmd, prev + Number(tx.nominal || 0));
  }

  // Rata-rata harian dihitung hanya dari hari aktif belanja (> 0)
  const activeValues = Array.from(dailyTotals.values()).filter((v) => v > 0);
  const totalMonth = activeValues.reduce((acc, v) => acc + v, 0);
  const dailyAverage = activeValues.length > 0 ? totalMonth / activeValues.length : 0;

  const days = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const ymd = targetPrefix + String(day).padStart(2, '0');
    const amount = dailyTotals.get(ymd) ?? 0;

    let level = 0;
    if (amount > 0 && dailyAverage > 0) {
      const ratio = amount / dailyAverage;
      if (ratio <= 0.5) level = 1;
      else if (ratio <= 1) level = 2;
      else if (ratio <= 2) level = 3;
      else level = 4;
    }

    days.push({
      day,
      ymd,
      amount,
      level,
    });
  }

  const firstWeekday = new Date(year, monthIndex, 1).getDay(); // 0=Min .. 6=Sab
  // Konversi agar Senin=0 .. Minggu=6 untuk grid 7 kolom standar Indonesia
  const leadingEmptyCells = (firstWeekday + 6) % 7;

  return {
    year,
    monthIndex,
    daysInMonth,
    leadingEmptyCells,
    totalMonth,
    dailyAverage,
    days,
  };
}