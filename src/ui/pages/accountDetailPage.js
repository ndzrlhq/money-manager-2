import { getActiveRows } from '../../db/dexieClient.js';
import { localInsert, localUpdate, localSoftDelete, generateUUID } from '../../db/outboxQueue.js';
import { findPeriodByDate, toLocalYmd } from '../../domain/budgetEngine.js';
import { formatRupiah, calculateAccountBalances } from '../../domain/balanceCalculator.js';
import { enhanceNeoControls, parseRupiahInput } from '../components/neoControls.js';
import { showNeoToast } from '../components/neoFeedback.js';
import { uiIcon, getAccountLogoHtml, getCategoryIconHtml } from '../components/icons.js';
import { openTransactionDetailModal } from '../components/transactionDetailModal.js';

let hideAccountBalance = true;
let lastRenderedAccountId = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatInputIdr(value) {
  const num = Math.round(Number(value || 0));
  if (!num) return '0';
  const sign = num < 0 ? '-' : '';
  return sign + Math.abs(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatDateTimeId(isoString) {
  if (!isoString) return '-';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '-';
  const tgl = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const jam = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return tgl + ' • ' + jam.replace('.', ':');
}

function openEditAkunModal({ akun, members, currentActorId, onSaved }) {
  const activeMembers = members.filter((m) => m.peran !== 'Sistem');
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Edit Akun Keuangan">' +
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<h2 class="page-title" style="font-size:1.0625rem;">Edit Akun Keuangan</h2>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' + uiIcon('x', 16) + '</button>' +
    '</div>' +
    '<form data-role="edit-akun-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
    '<label style="display:flex; flex-direction:column; gap:4px;">' +
    '<span class="meta-text">Nama Akun *</span>' +
    '<input class="neo-input" name="nama_akun" value="' + escapeHtml(akun.nama_akun) + '" required />' +
    '</label>' +
    '<label style="display:flex; flex-direction:column; gap:4px;">' +
    '<span class="meta-text">Jenis Akun *</span>' +
    '<select class="neo-input" name="jenis_akun">' +
    ['Rekening', 'Tunai', 'E-Wallet', 'Tabungan', 'Kartu Kredit', 'Lainnya']
      .map(
        (j) =>
          '<option value="' + j + '" ' + (akun.jenis_akun === j ? 'selected' : '') + '>' + j + '</option>'
      )
      .join('') +
    '</select>' +
    '</label>' +
    '<label style="display:flex; flex-direction:column; gap:4px;">' +
    '<span class="meta-text">Pemilik Akun *</span>' +
    '<select class="neo-input" name="id_anggota" required>' +
    activeMembers
      .map(
        (m) =>
          '<option value="' + m.id_anggota + '" ' +
          (akun.id_anggota === m.id_anggota ? 'selected' : '') +
          '>' + escapeHtml(m.nama) + '</option>'
      )
      .join('') +
    '</select>' +
    '</label>' +
    '<label style="display:flex; flex-direction:column; gap:4px;">' +
    '<span class="meta-text">Nomor Rekening / No. E-Wallet / Catatan</span>' +
    '<input class="neo-input" name="nomor_rekening" value="' + escapeHtml(akun.nomor_rekening || '') + '" placeholder="Mis. 1234567890 / 0812..." />' +
    '</label>' +
    '<div class="neo-feedback is-error" data-role="error" style="display:none;"></div>' +
    '<div style="display:flex; gap:10px;">' +
    '<button type="button" class="neo-btn" data-role="close" style="flex:1;">Batal</button>' +
    '<button type="submit" class="neo-btn neo-btn-amber" style="flex:1;">Simpan</button>' +
    '</div>' +
    '</form>' +
    '</div>';

  document.body.appendChild(backdrop);
  enhanceNeoControls(backdrop);

  const form = backdrop.querySelector('[data-role="edit-akun-form"]');
  const errEl = backdrop.querySelector('[data-role="error"]');
  const close = () => backdrop.remove();

  for (const btn of backdrop.querySelectorAll('[data-role="close"]')) {
    btn.addEventListener('click', close);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.style.display = 'none';
    const fd = new FormData(form);
    const nama = String(fd.get('nama_akun') || '').trim();
    const idAnggota = String(fd.get('id_anggota') || '');
    if (!nama || !idAnggota) {
      errEl.textContent = 'Nama akun dan pemilik wajib diisi.';
      errEl.style.display = 'flex';
      return;
    }

    try {
      await localUpdate(
        'akun_keuangan',
        akun.id_akun,
        {
          nama_akun: nama,
          jenis_akun: String(fd.get('jenis_akun') || akun.jenis_akun),
          id_anggota: idAnggota,
          nomor_rekening: String(fd.get('nomor_rekening') || '').trim() || null,
          },
        currentActorId
      );
      showNeoToast('Detail akun berhasil diperbarui.', { type: 'success' });
      close();
      if (onSaved) await onSaved();
    } catch (err) {
      errEl.textContent = err?.message || 'Gagal memperbarui akun.';
      errEl.style.display = 'flex';
    }
  });
}

function openUpdateSaldoModal({ akun, currentActorId, onSaved }) {
  const saldoSaatIni = Number(akun.saldo_terhitung || 0);
  const penyesuaianLama = Number(akun.saldo_penyesuaian || 0);

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Update Saldo Akun">' +
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<div>' +
    '<h2 class="page-title" style="font-size:1.0625rem;">Update Saldo</h2>' +
    '<div class="meta-text">' + escapeHtml(akun.nama_akun) + '</div>' +
    '</div>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' + uiIcon('x', 16) + '</button>' +
    '</div>' +
    '<form data-role="update-saldo-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
    '<div class="neo-mini-panel" style="display:flex; justify-content:space-between; align-items:center;">' +
    '<span class="meta-text">Saldo Tercatat Saat Ini</span>' +
    '<strong class="tabular-nums">' + formatRupiah(saldoSaatIni) + '</strong>' +
    '</div>' +
    '<label style="display:flex; flex-direction:column; gap:4px;">' +
    '<span class="meta-text">Saldo Aktual Terbaru (Rp) *</span>' +
    '<input class="neo-input tabular-nums" type="text" inputmode="numeric" name="saldo_baru" value="' +
    escapeHtml(formatInputIdr(saldoSaatIni)) + '" placeholder="0" required />' +
    '</label>' +
    '<div class="meta-text tabular-nums" data-role="selisih-preview">Selisih penyesuaian: Rp 0</div>' +
    '<div class="neo-feedback is-error" data-role="error" style="display:none;"></div>' +
    '<div style="display:flex; gap:10px;">' +
    '<button type="button" class="neo-btn" data-role="close" style="flex:1;">Batal</button>' +
    '<button type="submit" class="neo-btn neo-btn-amber" style="flex:1;">Simpan Saldo</button>' +
    '</div>' +
    '</form>' +
    '</div>';

  document.body.appendChild(backdrop);
  enhanceNeoControls(backdrop);

  const form = backdrop.querySelector('[data-role="update-saldo-form"]');
  const input = form.querySelector('[name="saldo_baru"]');
  const previewEl = form.querySelector('[data-role="selisih-preview"]');
  const errEl = form.querySelector('[data-role="error"]');
  const close = () => backdrop.remove();

  const parseSignedIdr = (raw) => {
    const cleaned = String(raw || '').trim();
    const isNeg = cleaned.startsWith('-');
    const absVal = parseRupiahInput(cleaned);
    return isNeg ? -absVal : absVal;
  };

  input?.addEventListener('input', () => {
    const raw = String(input.value || '').trim();
    const isNeg = raw.startsWith('-');
    const digits = raw.replace(/\D/g, '');
    input.value = digits
      ? (isNeg ? '-' : '') + digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
      : isNeg
      ? '-'
      : '';
    const val = parseSignedIdr(input.value);
    const diff = val - saldoSaatIni;
    const prefix = diff > 0 ? '+' : '';
    previewEl.textContent = 'Selisih penyesuaian: ' + prefix + formatRupiah(diff);
  });

  for (const btn of backdrop.querySelectorAll('[data-role="close"]')) {
    btn.addEventListener('click', close);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.style.display = 'none';
    const raw = String(input?.value || '').trim();
    if (raw === '') {
      errEl.textContent = 'Saldo aktual wajib diisi.';
      errEl.style.display = 'flex';
      return;
    }

    const saldoBaru = parseSignedIdr(raw);
    const selisih = saldoBaru - saldoSaatIni;
    const penyesuaianBaru = penyesuaianLama + selisih;
    if (selisih === 0) {
      showNeoToast('Saldo tidak berubah.', { type: 'warning' });
      close();
      return;
    }

    try {
      const [periods, categories] = await Promise.all([
        getActiveRows('periode_budget'),
        getActiveRows('kategori'),
      ]);
      const periode = findPeriodByDate(toLocalYmd(new Date()), periods);
      const isIncome = selisih > 0;
      const penyesuaianCat =
        categories.find((c) => (c.nama_kategori || '').toLowerCase().includes('penyesuaian saldo')) ||
        categories.find((c) => c.tipe === (isIncome ? 'Pemasukkan' : 'Pengeluaran') && !c.parent_id);

      await localInsert(
        'transaksi',
        {
          parent_id_transaksi: null,
          id_periode: periode?.id_periode ?? null,
          id_akun_asal: isIncome ? null : akun.id_akun,
          id_akun_tujuan: isIncome ? akun.id_akun : null,
          id_kategori: penyesuaianCat?.id_kategori ?? null,
          id_anggota: currentActorId,
          tipe: isIncome ? 'Pemasukkan' : 'Pengeluaran',
          nominal: Math.abs(selisih),
          biaya_admin: 0,
          tempat: 'Penyesuaian Saldo',
          catatan:
            'Penyesuaian Saldo (' +
            formatRupiah(saldoSaatIni) +
            ' → ' +
            formatRupiah(saldoBaru) +
            ')',
          tanggal_transaksi: new Date().toISOString(),
          mutation_id: generateUUID(),
        },
        currentActorId
      );
      showNeoToast('Saldo diperbarui & dicatat sebagai Penyesuaian Saldo.', { type: 'success' });
      close();
      if (onSaved) await onSaved();
    } catch (err) {
      errEl.textContent = err?.message || 'Gagal memperbarui saldo akun.';
      errEl.style.display = 'flex';
    }
  });
}

function openDeleteAkunModal({ akun, txCount, currentActorId, onDeleted }) {
  const expectedName = String(akun.nama_akun || '').trim();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Hapus Akun Keuangan">' +
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
    '<h2 class="page-title" style="font-size:1.0625rem; color:var(--expense-text);">Hapus Akun Keuangan</h2>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' + uiIcon('x', 16) + '</button>' +
    '</div>' +
    '<div class="meta-text" style="line-height:1.5;">' +
    'Akun <strong>' + escapeHtml(expectedName) + '</strong> akan dihapus secara aman (<em>soft delete</em>). ' +
    (txCount > 0
      ? 'Sebanyak <strong>' + txCount + ' transaksi</strong> yang terhubung tetap utuh dan tidak ikut terhapus.'
      : 'Belum ada transaksi yang terhubung dengan akun ini.') +
    '</div>' +
    '<form data-role="del-akun-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
    '<label style="display:flex; flex-direction:column; gap:4px;">' +
    '<span class="meta-text">Ketik ulang nama akun <strong>' + escapeHtml(expectedName) + '</strong> untuk konfirmasi:</span>' +
    '<input class="neo-input" name="confirm_name" placeholder="' + escapeHtml(expectedName) + '" autocomplete="off" />' +
    '</label>' +
    '<div class="neo-feedback is-error" data-role="error" style="display:none;"></div>' +
    '<div style="display:flex; gap:10px;">' +
    '<button type="button" class="neo-btn" data-role="close" style="flex:1;">Batal</button>' +
    '<button type="submit" class="neo-btn neo-btn-danger" data-role="submit-del" style="flex:1;" disabled>Hapus Akun</button>' +
    '</div>' +
    '</form>' +
    '</div>';

  document.body.appendChild(backdrop);
  const form = backdrop.querySelector('[data-role="del-akun-form"]');
  const input = form.querySelector('[name="confirm_name"]');
  const submitBtn = form.querySelector('[data-role="submit-del"]');
  const errEl = form.querySelector('[data-role="error"]');
  const close = () => backdrop.remove();

  input?.addEventListener('input', () => {
    submitBtn.disabled = String(input.value || '').trim() !== expectedName;
  });

  for (const btn of backdrop.querySelectorAll('[data-role="close"]')) {
    btn.addEventListener('click', close);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.style.display = 'none';
    if (String(input.value || '').trim() !== expectedName) {
      errEl.textContent = 'Nama akun tidak cocok. Ketik persis: ' + expectedName;
      errEl.style.display = 'flex';
      return;
    }

    try {
      await localSoftDelete('akun_keuangan', akun.id_akun, currentActorId);
      showNeoToast('Akun "' + expectedName + '" berhasil dihapus.', { type: 'success' });
      close();
      if (onDeleted) await onDeleted();
    } catch (err) {
      errEl.textContent = err?.message || 'Gagal menghapus akun.';
      errEl.style.display = 'flex';
    }
  });

  input?.focus();
}

export async function renderAccountDetailPage(
  container,
  { accountId, currentActorId = null, theme = 'light', onToggleTheme, onBack, onAfterMutate } = {}
) {
  if (lastRenderedAccountId !== accountId) {
    hideAccountBalance = true;
    lastRenderedAccountId = accountId;
  }

  const [members, accounts, categories, transactions] = await Promise.all([
    getActiveRows('anggota_keluarga'),
    getActiveRows('akun_keuangan'),
    getActiveRows('kategori'),
    getActiveRows('transaksi'),
  ]);

  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const categoryMap = new Map(categories.map((c) => [c.id_kategori, c]));
  const accountMap = new Map(accounts.map((a) => [a.id_akun, a]));

  const withBal = calculateAccountBalances(accounts, transactions, { currentActorId });
  const akun = withBal.find((a) => a.id_akun === accountId) || null;
  const maskBalance = (text) => (hideAccountBalance ? 'Rp •••••••' : text);

  const rerender = () =>
    renderAccountDetailPage(container, {
      accountId,
      currentActorId,
      theme,
      onToggleTheme,
      onBack,
      onAfterMutate,
    });

  if (!akun) {
    container.innerHTML =
      '<div class="app-shell">' +
      '<header class="page-header">' +
      '<div style="display:flex; align-items:center; gap:10px;">' +
      '<button type="button" class="neo-btn-icon" data-role="back" aria-label="Kembali">' + uiIcon('back', 18) + '</button>' +
      '<h1 class="page-title">Detail Akun</h1>' +
      '</div>' +
      '<button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">' +
      '<span class="theme-switch-thumb">' + uiIcon(theme === 'dark' ? 'moon' : 'sun', 14) + '</span>' +
      '</button>' +
      '</header>' +
      '<section class="neo-card"><div class="meta-text">Akun tidak ditemukan atau sudah dihapus.</div></section>' +
      '</div>';
    container.querySelector('[data-role="back"]')?.addEventListener('click', () => {
      lastRenderedAccountId = null;
      hideAccountBalance = true;
      if (onBack) onBack();
    });
    container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
      if (onToggleTheme) onToggleTheme();
    });
    return;
  }

  const ownerName = memberMap.get(akun.id_anggota) || '-';
  const relatedTx = transactions
    .filter((tx) => tx.id_akun_asal === akun.id_akun || tx.id_akun_tujuan === akun.id_akun)
    .sort((a, b) => new Date(b.tanggal_transaksi) - new Date(a.tanggal_transaksi));

  const formatAccountWithOwner = (id) => {
    const acc = accountMap.get(id);
    if (!acc) return 'Akun Dihapus';
    const own = memberMap.get(acc.id_anggota);
    return own ? acc.nama_akun + ' • ' + own : acc.nama_akun;
  };

  const txRowsHtml =
    relatedTx.length === 0
      ? '<div class="meta-text">Belum ada riwayat transaksi pada akun ini.</div>'
      : '<div class="tx-list">' +
        relatedTx
          .map((tx) => {
            const cat = categoryMap.get(tx.id_kategori);
            const parentCat = cat?.parent_id ? categoryMap.get(cat.parent_id) : null;
            const catLabel = parentCat
              ? parentCat.nama_kategori + ' • ' + cat.nama_kategori
              : cat?.nama_kategori || 'Tanpa Kategori';

            const isIncoming =
              tx.tipe === 'Pemasukkan' ||
              (tx.tipe === 'Transfer' && tx.id_akun_tujuan === akun.id_akun);
            const amountClass =
              tx.tipe === 'Transfer'
                ? 'amount-transfer'
                : isIncoming
                ? 'amount-income'
                : 'amount-expense';
            const prefix = tx.tipe === 'Transfer' ? (isIncoming ? '+' : '-') : isIncoming ? '+' : '-';

            const route =
              tx.tipe === 'Transfer'
                ? formatAccountWithOwner(tx.id_akun_asal) + ' → ' + formatAccountWithOwner(tx.id_akun_tujuan)
                : formatAccountWithOwner(isIncoming ? tx.id_akun_tujuan || tx.id_akun_asal : tx.id_akun_asal);

            return (
              '<div class="tx-row" data-tx-id="' + escapeHtml(tx.id_transaksi) + '" style="cursor:pointer;">' +
              getCategoryIconHtml(cat?.nama_kategori || '', tx.tipe, 36) +
              '<div class="tx-body">' +
              '<div class="tx-title">' + escapeHtml(catLabel) + '</div>' +
              '<div class="meta-text">' + escapeHtml(route) + '</div>' +
              '<div class="meta-text tabular-nums">' +
                escapeHtml(formatDateTimeId(tx.tanggal_transaksi)) +
                (tx.tempat ? ' • ' + escapeHtml(tx.tempat) : '') +
              '</div>' +
              (tx.catatan
                ? '<div class="meta-text" style="margin-top:2px;">' + escapeHtml(tx.catatan) + '</div>'
                : '') +
              '</div>' +
              '<strong class="tx-amount tabular-nums ' + amountClass + '">' +
                prefix + maskBalance(formatRupiah(tx.nominal)) +
              '</strong>' +
              '</div>'
            );
          })
          .join('') +
        '</div>';

  container.innerHTML =
    '<div class="app-shell">' +
    '<header class="page-header">' +
    '<div style="display:flex; align-items:center; gap:10px;">' +
    '<button type="button" class="neo-btn-icon" data-role="back" aria-label="Kembali">' + uiIcon('back', 18) + '</button>' +
    '<h1 class="page-title">Detail Akun</h1>' +
    '</div>' +
    '<div style="display:flex; align-items:center; gap:8px;">' +
    '<button type="button" class="neo-btn-icon" data-role="edit-akun" aria-label="Edit Akun">' + uiIcon('edit', 16) + '</button>' +
    '<button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">' +
    '<span class="theme-switch-thumb">' + uiIcon(theme === 'dark' ? 'moon' : 'sun', 14) + '</span>' +
    '</button>' +
    '</div>' +
    '</header>' +
    '<section class="neo-card" style="display:flex; flex-direction:column; gap:12px;">' +
    '<div style="display:flex; align-items:center; gap:12px;">' +
    getAccountLogoHtml(akun.nama_akun, akun.jenis_akun, 46) +
    '<div style="min-width:0; flex:1;">' +
    '<div style="font-size:1.125rem; font-weight:700; display:flex; align-items:center; gap:6px;">' +
    '<span>' + escapeHtml(akun.nama_akun) + '</span>' +
    '</div>' +
    '<div class="meta-text">' + escapeHtml(akun.jenis_akun) + ' • ' + escapeHtml(ownerName) +
    '</div>' +
    '</div>' +
    '</div>' +
    '<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; padding-top:10px; border-top:1px solid var(--shadow-dark);">' +
    '<div>' +
    '<div class="meta-text">Nominal Akun Saat Ini</div>' +
    '<div class="tabular-nums" style="font-size:1.625rem; font-weight:800; margin-top:2px;">' +
    maskBalance(formatRupiah(akun.saldo_terhitung)) +
    '</div>' +
    '</div>' +
    '<button type="button" class="neo-btn-icon ' + (hideAccountBalance ? 'is-active' : '') + '" data-role="toggle-eye" aria-label="Sembunyikan Saldo">' +
    uiIcon(hideAccountBalance ? 'eyeOff' : 'eye', 18) +
    '</button>' +
    '</div>' +
    (Number(akun.saldo_penyesuaian || 0) !== 0
      ? '<div style="display:flex; justify-content:space-between; font-size:0.8125rem;">' +
        '<span class="meta-text">Penyesuaian Saldo</span>' +
        '<strong class="tabular-nums">' + maskBalance(formatRupiah(akun.saldo_penyesuaian)) + '</strong>' +
        '</div>'
      : '') +
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding-top:10px; border-top:1px solid var(--shadow-dark);">' +
    '<div style="min-width:0;">' +
    '<div class="meta-text">Nomor Rekening / E-Wallet / Catatan</div>' +
    '<div style="font-size:0.875rem; font-weight:600; word-break:break-word;">' +
    escapeHtml(akun.nomor_rekening || 'Belum diisi') +
    '</div>' +
    '</div>' +
    (akun.nomor_rekening
      ? '<button type="button" class="neo-btn" data-role="copy-rek" style="flex-shrink:0;">Salin</button>'
      : '') +
    '</div>' +
    '<div style="display:flex; gap:10px; padding-top:6px;">' +
    '<button type="button" class="neo-btn neo-btn-amber" data-role="update-saldo" style="flex:1;">Update Saldo</button>' +
    '<button type="button" class="neo-btn neo-btn-danger" data-role="delete-akun" style="flex:1;">Hapus Akun</button>' +
    '</div>' +
    '</section>' +
    '<section class="neo-card">' +
    '<div class="section-header" style="margin-top:0;">' +
    '<span>Riwayat Transaksi</span>' +
    '<span class="meta-text tabular-nums">' + relatedTx.length + ' transaksi</span>' +
    '</div>' +
    txRowsHtml +
    '</section>' +
    '</div>';

  container.querySelector('[data-role="back"]')?.addEventListener('click', () => {
    lastRenderedAccountId = null;
    hideAccountBalance = true;
    if (onBack) onBack();
  });

  container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
    if (onToggleTheme) onToggleTheme();
  });

  container.querySelector('[data-role="toggle-eye"]')?.addEventListener('click', () => {
    hideAccountBalance = !hideAccountBalance;
    rerender();
  });

  container.querySelector('[data-role="copy-rek"]')?.addEventListener('click', async () => {
    if (!akun.nomor_rekening) return;
    await navigator.clipboard.writeText(akun.nomor_rekening);
    showNeoToast('Nomor rekening/catatan disalin.', { type: 'success' });
  });

  container.querySelector('[data-role="edit-akun"]')?.addEventListener('click', () => {
    openEditAkunModal({
      akun,
      members,
      currentActorId,
      onSaved: async () => {
        if (onAfterMutate) await onAfterMutate();
        rerender();
      },
    });
  });

  container.querySelector('[data-role="update-saldo"]')?.addEventListener('click', () => {
    openUpdateSaldoModal({
      akun,
      currentActorId,
      onSaved: async () => {
        if (onAfterMutate) await onAfterMutate();
        rerender();
      },
    });
  });

  container.querySelector('[data-role="delete-akun"]')?.addEventListener('click', () => {
    openDeleteAkunModal({
      akun,
      txCount: relatedTx.length,
      currentActorId,
      onDeleted: async () => {
        lastRenderedAccountId = null;
        hideAccountBalance = true;
        if (onAfterMutate) await onAfterMutate();
        if (onBack) onBack();
      },
    });
  });

  for (const row of container.querySelectorAll('[data-tx-id]')) {
    row.addEventListener('click', () => {
      openTransactionDetailModal(row.dataset.txId, {
        currentActorId,
        onAfterMutate: async () => {
          if (onAfterMutate) await onAfterMutate();
          rerender();
        },
      });
    });
  }
}