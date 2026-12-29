/**
 * Penjadwalan Tagihan Rutin, Cicilan Bertenor, & Jadwal Maintenance (v1.5)
 * Referensi: doc/prd-v1-5-money-manager-2.md Bagian 4.4 & 5.3
 */

import { toLocalYmd } from './budgetEngine.js';

/**
 * Mengembalikan jumlah hari dalam bulan tertentu (monthIndex: 0-11).
 */
export function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Date clamping: menjepit tanggal jatuh tempo 29-31 ke akhir bulan pendek (mis. 28/29 Feb).
 */
export function clampDayToMonth(year, monthIndex, targetDay) {
  const maxDay = getDaysInMonth(year, monthIndex);
  return Math.max(1, Math.min(Number(targetDay || 1), maxDay));
}

/**
 * Format Date lokal ke YYYY-MM-DD.
 */
function formatYmd(year, monthIndex, day) {
  const y = String(year);
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Menambahkan interval tunggal ('Hari' | 'Bulan') ke tanggal YYYY-MM-DD.
 * anchorDay opsional menjaga agar tagihan tgl 31 tetap kembali ke 31 setelah melewati Februari.
 */
export function addInterval(dateYmd, intervalSatuan, intervalNilai = 1, anchorDay = null) {
  if (!dateYmd || intervalSatuan === 'Sekali') return null;

  const [y, m, d] = dateYmd.split('-').map(Number);
  const step = Math.max(1, Number(intervalNilai || 1));

  if (intervalSatuan === 'Hari') {
    const next = new Date(y, m - 1, d + step);
    return toLocalYmd(next);
  }

  if (intervalSatuan === 'Bulan') {
    const totalMonths = (m - 1) + step;
    const nextYear = y + Math.floor(totalMonths / 12);
    const nextMonth = totalMonths % 12;
    const desiredDay = anchorDay ?? d;
    const clampedDay = clampDayToMonth(nextYear, nextMonth, desiredDay);
    return formatYmd(nextYear, nextMonth, clampedDay);
  }

  return null;
}

/**
 * Menghitung progres tenor cicilan:
 * tenor_berjalan = tenor_awal + jumlah_periode_terbayar (tidak menghitung periode ditunda).
 */
export function calculateBillTenor(bill, allBillDetails = []) {
  const tenorAwal = Number(bill.tenor_awal || 0);
  const jumlahTenor = Number(bill.jumlah_tenor || 0);

  const paidCount = allBillDetails.filter(
    (d) =>
      !d.is_deleted &&
      d.id_tagihan === bill.id_tagihan &&
      d.is_paid &&
      !d.is_ditunda
  ).length;

  const tenorBerjalan = tenorAwal + paidCount;
  const isLunas = jumlahTenor > 0 && tenorBerjalan >= jumlahTenor;

  return {
    tenorAwal,
    paidCount,
    tenorBerjalan,
    jumlahTenor,
    sisaTenor: jumlahTenor > 0 ? Math.max(0, jumlahTenor - tenorBerjalan) : 0,
    isLunas,
  };
}

/**
 * Menentukan tanggal jatuh tempo berikutnya untuk agenda_maintenance berulang.
 */
export function getNextMaintenanceDate(agenda) {
  if (!agenda || agenda.interval_satuan === 'Sekali') return null;
  const baseDate = toLocalYmd(agenda.tgl_jatuh_tempo);
  return addInterval(baseDate, agenda.interval_satuan, agenda.interval_nilai);
}

/**
 * Menghasilkan daftar "Akan Jatuh Tempo" (tagihan & cicilan) untuk panel Beranda.
 * Mendukung multi-occurrence mingguan lewat detail_tagihan_periode.
 */
export function getUpcomingBills(bills = [], billDetails = [], { todayYmd = toLocalYmd(new Date()), activePeriodeId = null } = {}) {
  const billMap = new Map(
    bills.filter((b) => !b.is_deleted && b.status_aktif).map((b) => [b.id_tagihan, b])
  );

  const items = [];

  for (const detail of billDetails) {
    if (detail.is_deleted || detail.is_paid || detail.is_ditunda) continue;
    if (activePeriodeId && detail.id_periode !== activePeriodeId) continue;

    const bill = billMap.get(detail.id_tagihan);
    if (!bill) continue;

    const dueYmd = toLocalYmd(detail.tgl_jatuh_tempo);
    const nominal =
      detail.nominal_override !== null && detail.nominal_override !== undefined
        ? Number(detail.nominal_override)
        : Number(bill.nominal || 0);

    const status = dueYmd && dueYmd < todayYmd ? 'Terlambat' : 'Akan Datang';
    const tenor = calculateBillTenor(bill, billDetails);

    items.push({
      id_tagihan: bill.id_tagihan,
      id_detail_tagihan: detail.id_detail_tagihan,
      id_periode: detail.id_periode,
      id_anggota: bill.id_anggota,
      id_kategori: bill.id_kategori,
      nama_tagihan: bill.nama_tagihan,
      tipe: bill.tipe,
      nominal,
      jatuh_tempo_ke: detail.jatuh_tempo_ke ?? 1,
      tgl_jatuh_tempo: dueYmd,
      status,
      tenor,
    });
  }

  return items.sort((a, b) => (a.tgl_jatuh_tempo || '9999-12-31').localeCompare(b.tgl_jatuh_tempo || '9999-12-31'));
}