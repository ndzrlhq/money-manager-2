import { getActiveRows } from '../../db/dexieClient.js';
import { localInsert, localUpdate, generateUUID } from '../../db/outboxQueue.js';
import { formatRupiah, filterVisibleAccounts } from '../../domain/balanceCalculator.js';
import {
  findPeriodByDate,
  isDateInClosedPeriod,
  toLocalYmd,
  ensureUpcomingPeriods,
} from '../../domain/budgetEngine.js';
import { enhanceNeoControls, parseRupiahInput, formatRupiahDigits } from './neoControls.js';
import { showNeoToast } from './neoFeedback.js';
import { uiIcon } from './icons.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function toLocalDateTimeInput(isoOrYmd) {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  if (!isoOrYmd) return `${toLocalYmd(now)}T${hh}:${mm}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd)) {
    return `${isoOrYmd}T${hh}:${mm}`;
  }
  const d = new Date(isoOrYmd);
  if (Number.isNaN(d.getTime())) return `${toLocalYmd(now)}T${hh}:${mm}`;
  return `${toLocalYmd(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildAccountOptions(accounts, memberMap, selectedValue = '') {
  return [...accounts]
    .sort((a, b) => {
      const byName = String(a.nama_akun || '').localeCompare(String(b.nama_akun || ''), 'id');
      if (byName !== 0) return byName;
      return String(memberMap.get(a.id_anggota) || '').localeCompare(
        String(memberMap.get(b.id_anggota) || ''),
        'id'
      );
    })
    .map((a) => {
      const owner = memberMap.get(a.id_anggota);
      const label = a.nama_akun + (owner ? ' • ' + owner : '');
      const selected = a.id_akun === selectedValue ? 'selected' : '';
      return (
        '<option value="' +
        escapeHtml(a.id_akun) +
        '" data-logo-name="' +
        escapeHtml(a.nama_akun) +
        '" data-logo-type="' +
        escapeHtml(a.jenis_akun) +
        '" ' +
        selected +
        '>' +
        escapeHtml(label) +
        '</option>'
      );
    })
    .join('');
}

function buildHierarchicalCategoryOptions(categories, selectedValue = '') {
  const byName = (a, b) =>
    String(a.nama_kategori || '').localeCompare(String(b.nama_kategori || ''), 'id');
  const roots = categories.filter((c) => !c.parent_id).sort(byName);
  const childrenByParent = new Map();
  const rootIds = new Set(roots.map((r) => r.id_kategori));

  for (const c of categories) {
    if (!c.parent_id) continue;
    if (!childrenByParent.has(c.parent_id)) childrenByParent.set(c.parent_id, []);
    childrenByParent.get(c.parent_id).push(c);
  }

  const ordered = [];
  for (const r of roots) {
    ordered.push({ ...r, _isSub: false });
    const subs = (childrenByParent.get(r.id_kategori) || []).sort(byName);
    for (const s of subs) {
      ordered.push({ ...s, _isSub: true });
    }
  }
  const orphans = categories
    .filter((c) => c.parent_id && !rootIds.has(c.parent_id))
    .sort(byName);
  for (const c of orphans) {
    ordered.push({ ...c, _isSub: true });
  }

  return ordered
    .map((c) => {
      const selected = c.id_kategori === selectedValue ? 'selected' : '';
      return (
        '<option value="' +
        escapeHtml(c.id_kategori) +
        '" data-cat-name="' +
        escapeHtml(c.nama_kategori) +
        '" data-cat-type="' +
        escapeHtml(c.tipe) +
        '" data-is-sub="' +
        (c._isSub ? 'true' : 'false') +
        '" ' +
        selected +
        '>' +
        escapeHtml(c.nama_kategori) +
        '</option>'
      );
    })
    .join('');
}

function buildSimpleOptions(items, valueKey, labelFn, selectedValue = '') {
  return items
    .map((item) => {
      const val = item[valueKey];
      const selected = val === selectedValue ? 'selected' : '';
      return (
        '<option value="' +
        escapeHtml(val) +
        '" ' +
        selected +
        '>' +
        escapeHtml(labelFn(item)) +
        '</option>'
      );
    })
    .join('');
}

/**
 * Membuka modal form pencatatan / edit transaksi (Pengeluaran / Pemasukkan / Transfer / Bayar Tagihan).
 */
export async function openTransactionForm({
  mode = 'Pengeluaran',
  editTx = null,
  currentActorId = null,
  defaultDateYmd = toLocalYmd(new Date()),
  onSaved,
} = {}) {
  const [accountsRaw, categoriesRaw, periods, goals, bills, billDetails, members] =
    await Promise.all([
      getActiveRows('akun_keuangan'),
      getActiveRows('kategori'),
      getActiveRows('periode_budget'),
      getActiveRows('goals_tabungan'),
      getActiveRows('tagihan_cicilan'),
      getActiveRows('detail_tagihan_periode'),
      getActiveRows('anggota_keluarga'),
    ]);

  const accounts = filterVisibleAccounts(accountsRaw, currentActorId).filter(
    (a) => a.status_aktif !== false
  );
  const activeCategories = categoriesRaw.filter((c) => c.status_app !== 'Non Aktif');
  const activeGoals = goals
    .filter((g) => g.status !== 'Selesai')
    .sort((a, b) => String(a.nama_goal || '').localeCompare(String(b.nama_goal || ''), 'id'));
  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const billMap = new Map(bills.map((b) => [b.id_tagihan, b]));

  const isEdit = Boolean(editTx);
  const effectiveMode = isEdit ? editTx.tipe : mode;
  const isBayarTagihan = !isEdit && effectiveMode === 'Bayar Tagihan';
  const effectiveTipe = isBayarTagihan ? 'Pengeluaran' : effectiveMode;
  const initialDateTimeLocal = isEdit
    ? toLocalDateTimeInput(editTx.tanggal_transaksi)
    : toLocalDateTimeInput(defaultDateYmd);

  const openPeriods = [...periods]
    .filter((p) => !p.is_closed)
    .sort((a, b) => String(a.tgl_mulai || '').localeCompare(String(b.tgl_mulai || '')));

  const defaultPeriod = findPeriodByDate(defaultDateYmd, openPeriods);
  const initialPeriodId = defaultPeriod?.id_periode || openPeriods[0]?.id_periode || '';

  const filteredCategories = activeCategories.filter((c) => {
    if (effectiveTipe === 'Transfer') return c.tipe === 'Transfer';
    if (effectiveTipe === 'Pemasukkan') return c.tipe === 'Pemasukkan';
    return c.tipe === 'Pengeluaran' || c.tipe === 'Cicilan';
  });

  const adminCategory =
    activeCategories.find((c) => c.nama_kategori.toLowerCase().includes('biaya admin')) ||
    activeCategories.find((c) => c.tipe === 'Pengeluaran') ||
    null;

  const defaultActorId =
    currentActorId || members.find((m) => m.peran !== 'Sistem')?.id_anggota || null;

  const buildBillChecklistInnerHtml = (periodId) => {
    if (!periodId) {
      return '<div class="neo-feedback is-warning">Pilih periode terlebih dahulu.</div>';
    }
    const items = billDetails
      .filter((bd) => !bd.is_paid && bd.id_periode === periodId)
      .map((bd) => {
        const master = billMap.get(bd.id_tagihan);
        if (!master) return null;
        return {
          id_detail_tagihan: bd.id_detail_tagihan,
          id_tagihan: bd.id_tagihan,
          id_kategori: master.id_kategori || '',
          nama_tagihan: master.nama_tagihan || 'Tagihan',
          tgl_jatuh_tempo: bd.tgl_jatuh_tempo || '-',
          status: master.status_aktif === false ? 'Non Aktif' : 'Belum Dibayar',
          nominal: Number(bd.nominal || master.nominal || 0),
        };
      })
      .filter(Boolean)
      .sort((a, b) => String(a.tgl_jatuh_tempo).localeCompare(String(b.tgl_jatuh_tempo)));

    if (items.length === 0) {
      return '<div class="neo-feedback is-warning">Tidak ada tagihan atau cicilan yang belum dibayar pada periode ini.</div>';
    }

    return (
      '<div class="neo-bill-checklist">' +
      items
        .map(
          (b) =>
            '<label class="neo-bill-item">' +
            '<input type="checkbox" data-bill-cb value="' +
            escapeHtml(b.id_detail_tagihan) +
            '" data-bill-id="' +
            escapeHtml(b.id_tagihan) +
            '" data-cat-id="' +
            escapeHtml(b.id_kategori) +
            '" data-bill-name="' +
            escapeHtml(b.nama_tagihan) +
            '" data-nominal="' +
            Number(b.nominal || 0) +
            '" />' +
            '<span style="flex:1; min-width:0;">' +
            '<div style="font-size:0.85rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' +
            escapeHtml(b.nama_tagihan) +
            '</div>' +
            '<div class="meta-text tabular-nums">' +
            escapeHtml(b.tgl_jatuh_tempo) +
            ' • ' +
            escapeHtml(b.status) +
            '</div>' +
            '</span>' +
            '<strong class="tabular-nums amount-expense" style="font-size:0.85rem;">' +
            formatRupiah(b.nominal) +
            '</strong>' +
            '</label>'
        )
        .join('') +
      '</div>'
    );
  };

  const showAsal = effectiveTipe === 'Pengeluaran' || effectiveTipe === 'Transfer';
  const showTujuan = effectiveTipe === 'Pemasukkan' || effectiveTipe === 'Transfer';
  const showKategori = effectiveTipe !== 'Transfer' && !isBayarTagihan;
  const showBiayaAdmin = !isEdit && (effectiveTipe === 'Transfer' || effectiveTipe === 'Pengeluaran');
  const modalTitle = isEdit ? 'Edit ' + effectiveTipe : 'Catat ' + mode;
  const submitLabel = isEdit ? 'Simpan Perubahan' : 'Simpan ' + mode;

  const formFieldsHtml = isBayarTagihan
    ? // === MODE BAYAR TAGIHAN: 2-BATCH ===
      // Batch 1
      '<div style="display:flex; flex-direction:column; gap:12px;">' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Waktu Transaksi *</label>' +
      '<input class="neo-input tabular-nums" type="datetime-local" name="tanggal" value="' +
      escapeHtml(initialDateTimeLocal) +
      '" />' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Akun Asal *</label>' +
      '<select class="neo-input" name="id_akun_asal" data-searchable="true" data-search-placeholder="Cari akun atau pemilik...">' +
      '<option value="">-- Pilih akun asal --</option>' +
      buildAccountOptions(accounts, memberMap, '') +
      '</select>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Tempat (Opsional)</label>' +
      '<input class="neo-input" type="text" name="tempat" placeholder="Contoh: Tokopedia, BCA Mobile..." value="" />' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Catatan *</label>' +
      '<input class="neo-input" type="text" name="catatan" placeholder="Keterangan pembayaran tagihan..." value="" />' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Periode yang Akan Dibayar *</label>' +
      '<select class="neo-input" name="id_periode_bayar" data-searchable="true" data-search-placeholder="Cari periode...">' +
      '<option value="">-- Pilih periode --</option>' +
      buildSimpleOptions(openPeriods, 'id_periode', (p) => p.nama_periode, initialPeriodId) +
      '</select>' +
      '</div>' +
      '<div class="meta-text" data-role="batch1-hint" style="font-size:0.78rem;">' +
      'Lengkapi semua isian bertanda * di atas untuk memilih tagihan &amp; cicilan.' +
      '</div>' +
      '</div>' +
      // Batch 2 (muncul setelah required Batch 1 terisi)
      '<div data-role="bill-batch-2" style="display:none; flex-direction:column; gap:12px; padding-top:12px; border-top:1px solid rgba(0,0,0,0.08);">' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Pilih Tagihan &amp; Cicilan (bisa lebih dari 1) *</label>' +
      '<div data-role="bill-checklist-wrap">' +
      buildBillChecklistInnerHtml(initialPeriodId) +
      '</div>' +
      '<div style="display:flex; justify-content:space-between; align-items:center; font-size:0.85rem; padding:6px 8px; border-radius:10px; background:rgba(0,0,0,0.03);">' +
      '<span class="meta-text" data-role="bill-count">0 tagihan dipilih</span>' +
      '<strong class="tabular-nums" data-role="bill-total">Total Pembayaran: Rp 0</strong>' +
      '</div>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Nominal Tambahan (Opsional, tercatat terpisah)</label>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="nominal_tambahan" placeholder="0" />' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Biaya Admin (Opsional, tercatat terpisah)</label>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="biaya_admin" placeholder="0" />' +
      '</div>' +
      '</div>'
    : // === MODE BIASA (Pengeluaran / Pemasukkan / Transfer / Edit) ===
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Nominal (Rp) *</label>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="nominal" placeholder="0" value="' +
      (isEdit ? escapeHtml(formatRupiahDigits(editTx.nominal)) : '') +
      '" />' +
      '</div>' +
      (showAsal
        ? '<div style="display:flex; flex-direction:column; gap:6px;">' +
          '<label class="meta-text">Dari Akun *</label>' +
          '<select class="neo-input" name="id_akun_asal" data-searchable="true" data-search-placeholder="Cari akun atau pemilik...">' +
          '<option value="">-- Pilih akun asal --</option>' +
          buildAccountOptions(accounts, memberMap, isEdit ? editTx.id_akun_asal || '' : '') +
          '</select>' +
          '</div>'
        : '') +
      (showTujuan
        ? '<div style="display:flex; flex-direction:column; gap:6px;">' +
          '<label class="meta-text">Ke Akun *</label>' +
          '<select class="neo-input" name="id_akun_tujuan" data-searchable="true" data-search-placeholder="Cari akun atau pemilik...">' +
          '<option value="">-- Pilih akun tujuan --</option>' +
          buildAccountOptions(accounts, memberMap, isEdit ? editTx.id_akun_tujuan || '' : '') +
          '</select>' +
          '</div>'
        : '') +
      (showKategori
        ? '<div style="display:flex; flex-direction:column; gap:6px;">' +
          '<label class="meta-text">Kategori *</label>' +
          '<select class="neo-input" name="id_kategori" data-searchable="true" data-search-placeholder="Cari kategori...">' +
          '<option value="">-- Pilih kategori --</option>' +
          buildHierarchicalCategoryOptions(filteredCategories, isEdit ? editTx.id_kategori || '' : '') +
          '</select>' +
          '</div>'
        : '') +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Waktu Transaksi *</label>' +
      '<input class="neo-input tabular-nums" type="datetime-local" name="tanggal" value="' +
      escapeHtml(initialDateTimeLocal) +
      '" />' +
      '</div>' +
      (showBiayaAdmin
        ? '<div style="display:flex; flex-direction:column; gap:6px;">' +
          '<label class="meta-text">Biaya Admin (Opsional, tercatat terpisah)</label>' +
          '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="biaya_admin" placeholder="0" />' +
          '</div>'
        : '') +
      (activeGoals.length > 0
        ? '<div style="display:flex; flex-direction:column; gap:6px;">' +
          '<label class="meta-text">Tautkan ke Goal Tabungan (Opsional)</label>' +
          '<select class="neo-input" name="id_goal">' +
          '<option value="">-- Tidak ada --</option>' +
          buildSimpleOptions(activeGoals, 'id_goal', (g) => g.nama_goal, isEdit ? editTx.id_goal || '' : '') +
          '</select>' +
          '</div>'
        : '') +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Tempat (Opsional)</label>' +
      '<input class="neo-input" type="text" name="tempat" placeholder="Contoh: Indomaret, Alfamart..." value="' +
      (isEdit ? escapeHtml(editTx.tempat || '') : '') +
      '" />' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:6px;">' +
      '<label class="meta-text">Catatan *</label>' +
      '<input class="neo-input" type="text" name="catatan" placeholder="Keterangan transaksi..." value="' +
      (isEdit ? escapeHtml(editTx.catatan || '') : '') +
      '" />' +
      '</div>';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="' +
    escapeHtml(modalTitle) +
    '">' +
    '<div style="display:flex; justify-content:space-between; align-items:center;">' +
    '<h2 class="page-title" style="font-size:1.125rem;">' +
    escapeHtml(modalTitle) +
    '</h2>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' +
    uiIcon('x', 18) +
    '</button>' +
    '</div>' +
    (accounts.length === 0
      ? '<div class="neo-feedback is-error">Belum ada akun keuangan aktif di database lokal. Tambahkan akun dulu (atau login &amp; sync dari Supabase).</div>'
      : '') +
    '<form data-role="tx-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
    formFieldsHtml +
    '<div data-role="error" class="neo-feedback is-error"></div>' +
    (!isEdit
      ? '<label style="display:flex; align-items:center; gap:8px; font-size:0.8125rem; color:var(--text-secondary);">' +
        '<input type="checkbox" data-role="keep-open" style="width:16px; height:16px;" />' +
        '<span>Tetap buka form setelah simpan (input berulang)</span>' +
        '</label>'
      : '') +
    '<button type="submit" class="neo-btn neo-btn-amber" ' +
    (accounts.length === 0 || !defaultActorId ? 'disabled' : '') +
    '>' +
    escapeHtml(submitLabel) +
    '</button>' +
    '<button type="button" class="neo-btn" data-role="hold-close" style="position:relative; overflow:hidden;">' +
    '<span data-role="hold-fill" style="position:absolute; left:0; top:0; bottom:0; width:0%; background:color-mix(in srgb, var(--expense-text) 20%, transparent); pointer-events:none;"></span>' +
    '<span style="position:relative; z-index:1;">Tahan untuk Tutup</span>' +
    '</button>' +
    '</form>' +
    '</div>';

  document.body.appendChild(backdrop);
  enhanceNeoControls(backdrop);

  const form = backdrop.querySelector('[data-role="tx-form"]');
  const errEl = backdrop.querySelector('[data-role="error"]');
  const closeBtn = backdrop.querySelector('[data-role="close"]');

  function close() {
    backdrop.remove();
  }

  closeBtn.addEventListener('click', close);
  const keepOpenEl = backdrop.querySelector('[data-role="keep-open"]');
  const holdBtn = backdrop.querySelector('[data-role="hold-close"]');
  const holdFill = backdrop.querySelector('[data-role="hold-fill"]');

  let holdTimer = null;
  const startHold = () => {
    if (holdFill) {
      holdFill.style.transition = 'width 0.65s linear';
      holdFill.style.width = '100%';
    }
    holdTimer = setTimeout(close, 650);
  };
  const cancelHold = () => {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (holdFill) {
      holdFill.style.transition = 'width 0.15s ease';
      holdFill.style.width = '0%';
    }
  };
  holdBtn?.addEventListener('pointerdown', startHold);
  holdBtn?.addEventListener('pointerup', cancelHold);
  holdBtn?.addEventListener('pointerleave', cancelHold);
  holdBtn?.addEventListener('pointercancel', cancelHold);

  // State & listener khusus 2-Batch Bayar Tagihan
  let currentBillCheckboxes = [];
  if (isBayarTagihan) {
    const tanggalInput = form.querySelector('input[name="tanggal"]');
    const akunSelect = form.querySelector('select[name="id_akun_asal"]');
    const catatanInput = form.querySelector('input[name="catatan"]');
    const periodeSelect = form.querySelector('select[name="id_periode_bayar"]');
    const batch1HintEl = form.querySelector('[data-role="batch1-hint"]');
    const batch2El = form.querySelector('[data-role="bill-batch-2"]');
    const checklistWrap = form.querySelector('[data-role="bill-checklist-wrap"]');
    const billCountEl = form.querySelector('[data-role="bill-count"]');
    const billTotalEl = form.querySelector('[data-role="bill-total"]');

    const syncBillSummary = () => {
      const checked = currentBillCheckboxes.filter((cb) => cb.checked);
      const total = checked.reduce((acc, cb) => acc + Number(cb.dataset.nominal || 0), 0);
      if (billCountEl) billCountEl.textContent = `${checked.length} tagihan dipilih`;
      if (billTotalEl) billTotalEl.textContent = `Total Pembayaran: ${formatRupiah(total)}`;
    };

    const bindBillCheckboxes = () => {
      currentBillCheckboxes = Array.from(checklistWrap.querySelectorAll('[data-bill-cb]'));
      for (const cb of currentBillCheckboxes) {
        cb.addEventListener('change', syncBillSummary);
      }
      syncBillSummary();
    };

    const checkBatch1Ready = () => {
      const dtOk = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(tanggalInput?.value || '').trim());
      const akunOk = Boolean(akunSelect?.value);
      const catatanOk = Boolean(String(catatanInput?.value || '').trim());
      const periodeOk = Boolean(periodeSelect?.value);
      const ready = dtOk && akunOk && catatanOk && periodeOk;

      if (batch2El) batch2El.style.display = ready ? 'flex' : 'none';
      if (batch1HintEl) batch1HintEl.style.display = ready ? 'none' : 'block';
    };

    bindBillCheckboxes();
    checkBatch1Ready();

    tanggalInput?.addEventListener('input', checkBatch1Ready);
    tanggalInput?.addEventListener('change', checkBatch1Ready);
    akunSelect?.addEventListener('change', checkBatch1Ready);
    catatanInput?.addEventListener('input', checkBatch1Ready);
    periodeSelect?.addEventListener('change', () => {
      if (checklistWrap) {
        checklistWrap.innerHTML = buildBillChecklistInnerHtml(periodeSelect.value);
        bindBillCheckboxes();
      }
      checkBatch1Ready();
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';

    const fd = new FormData(form);
    const nominal = isBayarTagihan ? 0 : parseRupiahInput(fd.get('nominal'));
    const nominalTambahan = isBayarTagihan ? parseRupiahInput(fd.get('nominal_tambahan')) : 0;
    const biayaAdmin = parseRupiahInput(fd.get('biaya_admin'));
    const dtVal = String(fd.get('tanggal') || '').trim();
    const idAkunAsal = fd.get('id_akun_asal') ? String(fd.get('id_akun_asal')) : null;
    const idAkunTujuan = fd.get('id_akun_tujuan') ? String(fd.get('id_akun_tujuan')) : null;
    const idPeriodeBayar = fd.get('id_periode_bayar') ? String(fd.get('id_periode_bayar')) : null;
    const idGoal = fd.get('id_goal') ? String(fd.get('id_goal')) : null;
    const tempat = String(fd.get('tempat') || '').trim() || null;
    const catatan = String(fd.get('catatan') || '').trim();

    if (!dtVal || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dtVal)) {
      errEl.textContent = 'Waktu transaksi wajib diisi.';
      return;
    }

    if (showAsal && !idAkunAsal) {
      errEl.textContent = 'Akun asal wajib dipilih.';
      return;
    }

    if (showTujuan && !idAkunTujuan) {
      errEl.textContent = 'Akun tujuan wajib dipilih.';
      return;
    }

    if (!catatan) {
      errEl.textContent = 'Catatan wajib diisi.';
      return;
    }

    if (isBayarTagihan) {
      if (!idPeriodeBayar) {
        errEl.textContent = 'Periode yang akan dibayar wajib dipilih.';
        return;
      }
      const selectedBills = currentBillCheckboxes.filter((cb) => cb.checked);
      if (selectedBills.length === 0) {
        errEl.textContent = 'Pilih minimal satu tagihan atau cicilan yang akan dibayar.';
        return;
      }
    } else {
      if (nominal <= 0) {
        errEl.textContent = 'Nominal wajib diisi dan harus lebih dari 0.';
        return;
      }
      if (effectiveTipe === 'Transfer' && idAkunAsal === idAkunTujuan) {
        errEl.textContent = 'Akun asal dan akun tujuan transfer harus berbeda.';
        return;
      }
    }

    let idKategori = fd.get('id_kategori') ? String(fd.get('id_kategori')) : null;
    if (showKategori && !idKategori) {
      errEl.textContent = 'Kategori wajib dipilih.';
      return;
    }

    const [datePart, timePart] = dtVal.split('T');
    if (isDateInClosedPeriod(datePart, periods)) {
      errEl.textContent = 'Tanggal ini berada di periode Tutup Buku (terkunci).';
      return;
    }

    if (effectiveTipe === 'Transfer') {
      idKategori = filteredCategories[0]?.id_kategori || null;
      if (!idKategori) {
        errEl.textContent = 'Kategori Transfer wajib tersedia sebelum menyimpan.';
        return;
      }
    }

    const allPeriods = await ensureUpcomingPeriods({
      actorId: defaultActorId,
      targetDateYmd: datePart,
    });
    const matchedPeriod = findPeriodByDate(datePart, allPeriods);
    const targetPeriodId = (isBayarTagihan ? idPeriodeBayar : matchedPeriod?.id_periode) ?? null;

    const [y, m, d] = datePart.split('-').map(Number);
    const [hh, mm] = timePart.split(':').map(Number);
    const txIso = new Date(y, m - 1, d, hh, mm, 0).toISOString();

    try {
      if (isEdit) {
        const updatedTx = await localUpdate(
          'transaksi',
          editTx.id_transaksi,
          {
            id_periode: targetPeriodId,
            id_akun_asal: showAsal ? idAkunAsal : null,
            id_akun_tujuan: showTujuan ? idAkunTujuan : null,
            id_kategori: idKategori,
            id_goal: idGoal,
            nominal,
            catatan,
            tempat,
            tanggal_transaksi: txIso,
          },
          defaultActorId
        );
        showNeoToast('Perubahan transaksi disimpan.', { type: 'success' });
        if (onSaved) await onSaved(updatedTx);
        close();
        return;
      }

      if (isBayarTagihan) {
        const selectedBills = currentBillCheckboxes.filter((cb) => cb.checked);
        const isBulk = selectedBills.length > 1;
        const mutationId =
          isBulk || nominalTambahan > 0 || biayaAdmin > 0 ? generateUUID() : null;
        let firstTx = null;

        for (const cb of selectedBills) {
          const idDetailTagihan = cb.value;
          const idTagihan = cb.dataset.billId || null;
          const billCatId = cb.dataset.catId || filteredCategories[0]?.id_kategori || null;
          const billNominal = Number(cb.dataset.nominal || 0);
          const billName = cb.dataset.billName || '';

          const txRow = await localInsert(
            'transaksi',
            {
              parent_id_transaksi: null,
              id_periode: targetPeriodId,
              id_akun_asal: idAkunAsal,
              id_akun_tujuan: null,
              id_kategori: billCatId,
              id_anggota: defaultActorId,
              id_tagihan: idTagihan,
              id_detail_tagihan: idDetailTagihan,
              id_goal: null,
              tipe: 'Pengeluaran',
              nominal: billNominal,
              biaya_admin: 0,
              catatan: isBulk ? `${catatan} (${billName})` : catatan,
              tempat,
              tanggal_transaksi: txIso,
              bulk_bayar_tagihan: isBulk,
              mutation_id: mutationId,
            },
            defaultActorId
          );
          if (!firstTx) firstTx = txRow;

          await localUpdate(
            'detail_tagihan_periode',
            idDetailTagihan,
            { is_paid: true, paid_at: new Date().toISOString() },
            defaultActorId
          );
        }

        if (nominalTambahan > 0 && idAkunAsal) {
          const extraCatId = filteredCategories[0]?.id_kategori || null;
          await localInsert(
            'transaksi',
            {
              parent_id_transaksi: firstTx?.id_transaksi ?? null,
              id_periode: targetPeriodId,
              id_akun_asal: idAkunAsal,
              id_akun_tujuan: null,
              id_kategori: extraCatId,
              id_anggota: defaultActorId,
              id_tagihan: null,
              id_detail_tagihan: null,
              id_goal: null,
              tipe: 'Pengeluaran',
              nominal: nominalTambahan,
              biaya_admin: 0,
              catatan: 'Nominal tambahan — ' + catatan,
              tempat,
              tanggal_transaksi: txIso,
              bulk_bayar_tagihan: false,
              mutation_id: mutationId,
            },
            defaultActorId
          );
        }

        if (biayaAdmin > 0 && idAkunAsal && adminCategory) {
          await localInsert(
            'transaksi',
            {
              parent_id_transaksi: firstTx?.id_transaksi ?? null,
              id_periode: targetPeriodId,
              id_akun_asal: idAkunAsal,
              id_akun_tujuan: null,
              id_kategori: adminCategory.id_kategori,
              id_anggota: defaultActorId,
              id_tagihan: null,
              id_detail_tagihan: null,
              id_goal: null,
              tipe: 'Pengeluaran',
              nominal: biayaAdmin,
              biaya_admin: 0,
              catatan: 'Biaya admin — ' + catatan,
              tempat,
              tanggal_transaksi: txIso,
              bulk_bayar_tagihan: false,
              mutation_id: mutationId,
            },
            defaultActorId
          );
        }

        showNeoToast(`${selectedBills.length} tagihan berhasil dibayar.`, { type: 'success' });
        if (onSaved) await onSaved(firstTx);
        close();
        return;
      }

      const mutationId = biayaAdmin > 0 ? generateUUID() : null;
      const mainTx = await localInsert(
        'transaksi',
        {
          parent_id_transaksi: null,
          id_periode: targetPeriodId,
          id_akun_asal: showAsal ? idAkunAsal : null,
          id_akun_tujuan: showTujuan ? idAkunTujuan : null,
          id_kategori: idKategori,
          id_anggota: defaultActorId,
          id_tagihan: null,
          id_detail_tagihan: null,
          id_goal: idGoal,
          tipe: effectiveTipe,
          nominal,
          biaya_admin: 0,
          catatan,
          tempat,
          tanggal_transaksi: txIso,
          bulk_bayar_tagihan: false,
          mutation_id: mutationId,
        },
        defaultActorId
      );

      if (biayaAdmin > 0 && showAsal && idAkunAsal && adminCategory) {
        await localInsert(
          'transaksi',
          {
            parent_id_transaksi: mainTx.id_transaksi,
            id_periode: targetPeriodId,
            id_akun_asal: idAkunAsal,
            id_akun_tujuan: null,
            id_kategori: adminCategory.id_kategori,
            id_anggota: defaultActorId,
            id_tagihan: null,
            id_detail_tagihan: null,
            id_goal: null,
            tipe: 'Pengeluaran',
            nominal: biayaAdmin,
            biaya_admin: 0,
            catatan: 'Biaya admin — ' + catatan,
            tempat,
            tanggal_transaksi: txIso,
            bulk_bayar_tagihan: false,
            mutation_id: mutationId,
          },
          defaultActorId
        );
      }

      showNeoToast('Transaksi berhasil disimpan.', { type: 'success' });
      if (onSaved) await onSaved(mainTx);
      if (keepOpenEl?.checked) {
        const nomInput = form.querySelector('input[name="nominal"]');
        const admInput = form.querySelector('input[name="biaya_admin"]');
        const tmpInput = form.querySelector('input[name="tempat"]');
        const catInput = form.querySelector('input[name="catatan"]');
        if (nomInput) nomInput.value = '';
        if (admInput) admInput.value = '';
        if (tmpInput) tmpInput.value = '';
        if (catInput) catInput.value = '';
        nomInput?.focus();
      } else {
        close();
      }
    } catch (err) {
      console.error('[TransactionForm] Gagal menyimpan:', err);
      errEl.textContent = err?.message || 'Gagal menyimpan transaksi.';
    }
  });
}