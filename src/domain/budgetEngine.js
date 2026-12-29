/**
 * Kalkulasi Budget 3-Lapis (Bottom-Up Roll-Up), Maintenance Lintas Bulan,
 * Estimasi Pemasukkan, & Kunci Tutup Buku (v1.5)
 * Referensi: doc/prd-v1-5-money-manager-2.md Bagian 4.3 & 5.3
 */

import { getActiveRows } from '../db/dexieClient.js';
import { localInsert } from '../db/outboxQueue.js';

/**
 * Mengambil string YYYY-MM dari tanggal ISO / timestamptz / YYYY-MM-DD dalam waktu lokal.
 */
export function toLocalYearMonth(dateInput) {
  if (!dateInput) return '';
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return dateInput.slice(0, 7);
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * Mengambil string YYYY-MM-DD dalam zona waktu lokal perangkat.
 */
export function toLocalYmd(dateInput) {
  if (!dateInput) return '';
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return dateInput;
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Memetakan periode_budget ke 3 sub-tab Tab Budget:
 * - lewat (is_closed === true)
 * - aktif (periode terbuka paling awal atau yang mencakup hari ini)
 * - mendatang (periode terbuka setelah periode aktif)
 */
export function classifyPeriods(periods = [], now = new Date()) {
  const activePeriods = periods.filter((p) => !p.is_deleted);
  const lewat = activePeriods
    .filter((p) => p.is_closed)
    .sort((a, b) => b.kode_bulan_tahun.localeCompare(a.kode_bulan_tahun));

  const open = activePeriods
    .filter((p) => !p.is_closed)
    .sort((a, b) => a.kode_bulan_tahun.localeCompare(b.kode_bulan_tahun));

  const currentYm = toLocalYearMonth(now);
  let aktif = open.find((p) => p.kode_bulan_tahun === currentYm) || open[0] || null;
  const mendatang = open.filter((p) => !aktif || p.id_periode !== aktif.id_periode);

  return { aktif, mendatang, lewat };
}

/**
 * Memetakan tanggal transaksi (waktu lokal) ke periode_budget yang sesuai.
 */
export function findPeriodByDate(dateInput, periods = []) {
  const ymd = toLocalYmd(dateInput);
  const ym = ymd.slice(0, 7);
  if (!ym) return null;

  const activePeriods = periods.filter((p) => !p.is_deleted);
  return (
    activePeriods.find((p) => p.kode_bulan_tahun === ym) ||
    activePeriods.find((p) => {
      const start = toLocalYmd(p.tgl_mulai);
      const end = toLocalYmd(p.tgl_selesai);
      return start && end && ymd >= start && ymd <= end;
    }) ||
    null
  );
}

/**
 * Mengecek apakah tanggal berada pada periode yang sudah Tutup Buku (is_closed = true).
 */
export function isDateInClosedPeriod(dateInput, periods = []) {
  const periode = findPeriodByDate(dateInput, periods);
  return Boolean(periode?.is_closed);
}

/**
 * Memastikan periode_budget tersedia secara idempotent untuk bulan berjalan
 * hingga `monthsAhead` bulan ke depan (default 3 bulan) serta bulan dari `targetDateYmd`.
 * Periode baru langsung dimasukkan ke IndexedDB + sync_outbox Supabase.
 */
export async function ensureUpcomingPeriods({
  actorId = null,
  monthsAhead = 3,
  targetDateYmd = null,
} = {}) {
  const existing = await getActiveRows('periode_budget');
  const existingCodes = new Set(existing.map((p) => p.kode_bulan_tahun).filter(Boolean));
  const neededCodes = new Set();

  const now = new Date();
  for (let offset = 0; offset <= monthsAhead; offset += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    neededCodes.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  if (targetDateYmd) {
    const targetYm = toLocalYearMonth(targetDateYmd);
    if (/^\d{4}-\d{2}$/.test(targetYm)) {
      neededCodes.add(targetYm);
    }
  }

  const created = [];
  for (const kode of neededCodes) {
    if (existingCodes.has(kode)) continue;
    existingCodes.add(kode);

    const [y, m] = kode.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1, 0, 0, 0);
    const lastDay = new Date(y, m, 0, 23, 59, 59);
    const namaPeriode = firstDay.toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });

    const row = await localInsert(
      'periode_budget',
      {
        kode_bulan_tahun: kode,
        nama_periode: namaPeriode.charAt(0).toUpperCase() + namaPeriode.slice(1),
        tgl_mulai: firstDay.toISOString(),
        tgl_selesai: lastDay.toISOString(),
        is_closed: false,
        closed_at: null,
      },
      actorId
    );
    created.push(row);
  }

  return [...existing, ...created];
}

/**
 * Menghitung pohon Budget 3-Lapis (Kategori -> Sub Kategori -> Tagihan/Cicilan)
 * untuk satu periode_budget.
 */
export function calculatePeriodBudgetTree({
  periode,
  categories = [],
  budgetInputs = [],
  bills = [],
  billDetails = [],
  transactions = [],
  incomeEstimates = [],
  maintenanceAgendas = [],
}) {
  if (!periode) {
    return {
      grandTotalBudget: 0,
      totalRealisasi: 0,
      sisaBudget: 0,
      totalEstimasiPemasukkan: 0,
      selisihEstimasi: 0,
      kategoriTree: [],
    };
  }

  const periodeId = periode.id_periode;
  const periodeYm = periode.kode_bulan_tahun;

  // Filter hanya kategori pengeluaran & cicilan (Transfer & Pemasukkan dikecualikan)
  const budgetableCategories = categories.filter(
    (c) =>
      !c.is_deleted &&
      (c.tipe === 'Pengeluaran' || c.tipe === 'Cicilan')
  );

  // Map nominal_budget_input per kategori
  const inputMap = new Map();
  for (const b of budgetInputs) {
    if (b.is_deleted || b.id_periode !== periodeId) continue;
    inputMap.set(b.id_kategori_utama, Number(b.nominal_budget_input || 0));
  }

  // Map detail_tagihan_periode per id_tagihan pada periode ini (bisa multi-occurrence mingguan)
  const detailsByBill = new Map();
  for (const d of billDetails) {
    if (d.is_deleted || d.id_periode !== periodeId) continue;
    if (!detailsByBill.has(d.id_tagihan)) detailsByBill.set(d.id_tagihan, []);
    detailsByBill.get(d.id_tagihan).push(d);
  }

  // Hitung tagihan per kategori (Lapis 3)
  const billSumByCat = new Map();
  const billItemsByCat = new Map();

  for (const bill of bills) {
    if (bill.is_deleted || !bill.status_aktif) continue;
    const details = detailsByBill.get(bill.id_tagihan) || [];

    // Jika sudah ada baris detail_tagihan_periode, pakai baris tersebut (dukung mingguan & ditunda)
    if (details.length > 0) {
      for (const detail of details) {
        const effectiveNominal =
          detail.nominal_override !== null && detail.nominal_override !== undefined
            ? Number(detail.nominal_override)
            : Number(bill.nominal || 0);

        const item = {
          ...bill,
          detail,
          nominal_efektif: detail.is_ditunda ? 0 : effectiveNominal,
          is_paid: Boolean(detail.is_paid),
          is_ditunda: Boolean(detail.is_ditunda),
        };

        if (!billItemsByCat.has(bill.id_kategori)) billItemsByCat.set(bill.id_kategori, []);
        billItemsByCat.get(bill.id_kategori).push(item);

        if (!detail.is_ditunda) {
          billSumByCat.set(
            bill.id_kategori,
            (billSumByCat.get(bill.id_kategori) ?? 0) + effectiveNominal
          );
        }
      }
    } else {
      // Fallback bila periode belum memiliki baris detail_tagihan_periode
      const nominal = Number(bill.nominal || 0);
      if (!billItemsByCat.has(bill.id_kategori)) billItemsByCat.set(bill.id_kategori, []);
      billItemsByCat.get(bill.id_kategori).push({
        ...bill,
        detail: null,
        nominal_efektif: nominal,
        is_paid: false,
        is_ditunda: false,
      });
      billSumByCat.set(bill.id_kategori, (billSumByCat.get(bill.id_kategori) ?? 0) + nominal);
    }
  }

  // Aturan v1.5: estimasi_biaya agenda_maintenance masuk ke bulan tgl_jatuh_tempo selama is_completed === false
  const maintenanceSumByCat = new Map();
  for (const ag of maintenanceAgendas) {
    if (ag.is_deleted || ag.is_completed) continue;
    if (toLocalYearMonth(ag.tgl_jatuh_tempo) !== periodeYm) continue;
    const est = Number(ag.estimasi_biaya || 0);
    maintenanceSumByCat.set(
      ag.id_kategori,
      (maintenanceSumByCat.get(ag.id_kategori) ?? 0) + est
    );
  }

  // Realisasi pengeluaran per kategori
  const spentByCat = new Map();
  for (const tx of transactions) {
    if (tx.is_deleted || tx.tipe !== 'Pengeluaran') continue;
    const txPeriodeMatch = tx.id_periode
      ? tx.id_periode === periodeId
      : toLocalYearMonth(tx.tanggal_transaksi) === periodeYm;
    if (!txPeriodeMatch) continue;
    spentByCat.set(tx.id_kategori, (spentByCat.get(tx.id_kategori) ?? 0) + Number(tx.nominal || 0));
  }

  // Bangun pohon Lapis 1 -> Lapis 2 -> Lapis 3
  const l1Cats = budgetableCategories.filter((c) => !c.parent_id);
  const l2ByParent = new Map();
  for (const sub of budgetableCategories) {
    if (!sub.parent_id) continue;
    if (!l2ByParent.has(sub.parent_id)) l2ByParent.set(sub.parent_id, []);
    l2ByParent.get(sub.parent_id).push(sub);
  }

  const kategoriTree = l1Cats.map((kat) => {
    const subs = (l2ByParent.get(kat.id_kategori) || []).map((sub) => {
      const inputSub = inputMap.get(sub.id_kategori) ?? 0;
      const tagihanSub = billSumByCat.get(sub.id_kategori) ?? 0;
      const maintenanceSub = maintenanceSumByCat.get(sub.id_kategori) ?? 0;
      const totalSub = inputSub + tagihanSub + maintenanceSub;
      const realisasiSub = spentByCat.get(sub.id_kategori) ?? 0;

      return {
        ...sub,
        input_user: inputSub,
        total_tagihan: tagihanSub,
        total_maintenance: maintenanceSub,
        total_budget: totalSub,
        realisasi: realisasiSub,
        sisa: totalSub - realisasiSub,
        tagihan_items: billItemsByCat.get(sub.id_kategori) || [],
      };
    });

    const inputKat = inputMap.get(kat.id_kategori) ?? 0;
    const tagihanKat = billSumByCat.get(kat.id_kategori) ?? 0;
    const maintenanceKat = maintenanceSumByCat.get(kat.id_kategori) ?? 0;
    const totalFromSubs = subs.reduce((acc, s) => acc + s.total_budget, 0);
    const totalBudgetKat = inputKat + tagihanKat + maintenanceKat + totalFromSubs;

    const realisasiDirect = spentByCat.get(kat.id_kategori) ?? 0;
    const realisasiSubs = subs.reduce((acc, s) => acc + s.realisasi, 0);
    const totalRealisasiKat = realisasiDirect + realisasiSubs;

    return {
      ...kat,
      input_user: inputKat,
      total_tagihan: tagihanKat,
      total_maintenance: maintenanceKat,
      total_from_subs: totalFromSubs,
      total_budget: totalBudgetKat,
      realisasi: totalRealisasiKat,
      sisa: totalBudgetKat - totalRealisasiKat,
      tagihan_items: billItemsByCat.get(kat.id_kategori) || [],
      sub_kategori: subs,
    };
  });

  const grandTotalBudget = kategoriTree.reduce((acc, k) => acc + k.total_budget, 0);
  const totalRealisasi = kategoriTree.reduce((acc, k) => acc + k.realisasi, 0);

  const totalEstimasiPemasukkan = incomeEstimates
    .filter((e) => !e.is_deleted && e.id_periode === periodeId)
    .reduce((acc, e) => acc + Number(e.nominal || 0), 0);

  return {
    grandTotalBudget,
    totalRealisasi,
    sisaBudget: grandTotalBudget - totalRealisasi,
    totalEstimasiPemasukkan,
    selisihEstimasi: totalEstimasiPemasukkan - grandTotalBudget,
    kategoriTree,
  };
}