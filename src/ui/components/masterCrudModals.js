import { getActiveRows } from '../../db/dexieClient.js';
import { localInsert, localUpdate } from '../../db/outboxQueue.js';
import { toLocalYmd } from '../../domain/budgetEngine.js';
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

function buildCategoryOptionsHtml(categories, selectedId = '') {
  const roots = categories.filter((c) => !c.parent_id);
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
    for (const s of childrenByParent.get(r.id_kategori) || []) {
      ordered.push({ ...s, _isSub: true });
    }
  }
  for (const c of categories) {
    if (c.parent_id && !rootIds.has(c.parent_id)) {
      ordered.push({ ...c, _isSub: true });
    }
  }

  return ordered
    .map(
      (c) =>
        '<option value="' +
        escapeHtml(c.id_kategori) +
        '" data-cat-name="' +
        escapeHtml(c.nama_kategori) +
        '" data-cat-type="' +
        escapeHtml(c.tipe) +
        '" data-is-sub="' +
        (c._isSub ? 'true' : 'false') +
        '" ' +
        (c.id_kategori === selectedId ? 'selected' : '') +
        '>' +
        escapeHtml(c.nama_kategori) +
        '</option>'
    )
    .join('');
}

/**
 * Helper umum untuk menampilkan modal form neomorphic dan menjalankan onSubmit.
 */
function openGenericModal({ title, fieldsHtml, submitLabel = 'Simpan', onSubmit }) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    '<div class="modal-card" role="dialog" aria-modal="true" aria-label="' +
    escapeHtml(title) +
    '">' +
    '<div style="display:flex; justify-content:space-between; align-items:center;">' +
    '<h2 class="page-title" style="font-size:1.125rem;">' +
    escapeHtml(title) +
    '</h2>' +
    '<button type="button" class="neo-btn-icon" data-role="close" aria-label="Tutup">' +
    uiIcon('x', 18) +
    '</button>' +
    '</div>' +
    '<form data-role="crud-form" novalidate style="display:flex; flex-direction:column; gap:12px;">' +
    fieldsHtml +
    '<div class="neo-feedback is-error" data-role="error"></div>' +
    '<label style="display:flex; align-items:center; gap:8px; font-size:0.8125rem; color:var(--text-secondary);">' +
    '<input type="checkbox" data-role="keep-open" style="width:16px; height:16px;" />' +
    '<span>Tetap buka form setelah simpan (input berulang)</span>' +
    '</label>' +
    '<button type="submit" class="neo-btn neo-btn-amber">' +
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

  const form = backdrop.querySelector('[data-role="crud-form"]');
  const errEl = backdrop.querySelector('[data-role="error"]');
  const keepOpenEl = backdrop.querySelector('[data-role="keep-open"]');
  const holdBtn = backdrop.querySelector('[data-role="hold-close"]');
  const holdFill = backdrop.querySelector('[data-role="hold-fill"]');
  const close = () => backdrop.remove();

  backdrop.querySelector('[data-role="close"]')?.addEventListener('click', close);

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

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    try {
      await onSubmit(new FormData(form));
      showNeoToast(title + ' berhasil disimpan.', { type: 'success' });
      if (keepOpenEl?.checked) {
        form.reset();
        keepOpenEl.checked = true;
      } else {
        close();
      }
    } catch (err) {
      errEl.textContent = err?.message || 'Gagal menyimpan data.';
    }
  });
}

export async function openAddAkunModal({ currentActorId = null, onSaved } = {}) {
  const members = await getActiveRows('anggota_keluarga');
  const activeMembers = members.filter((m) => m.peran !== 'Sistem');
  const defaultOwner = currentActorId || activeMembers[0]?.id_anggota || '';
  const iconOptions = [
    { value: '', label: 'Otomatis (sesuai nama akun)' },
    { value: 'bca', label: 'BCA' },
    { value: 'bni', label: 'BNI' },
    { value: 'bri', label: 'BRI' },
    { value: 'mandiri', label: 'Mandiri' },
    { value: 'bsi', label: 'BSI' },
    { value: 'gopay', label: 'GoPay' },
    { value: 'ovo', label: 'OVO' },
    { value: 'shopeepay', label: 'ShopeePay' },
    { value: 'dana', label: 'DANA' },
    { value: 'flazz', label: 'Flazz' },
    { value: 'tapcash', label: 'TapCash' },
    { value: 'linkaja', label: 'LinkAja' },
    { value: 'cash', label: 'Cash / Tunai' },
  ];

  openGenericModal({
    title: 'Tambah Akun Keuangan',
    fieldsHtml:
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Nama Akun *</span>' +
      '<input class="neo-input" name="nama_akun" placeholder="Mis. BCA, GoPay, Kas" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Jenis Akun *</span>' +
      '<select class="neo-input" name="jenis_akun">' +
      '<option value="Rekening">Rekening</option>' +
      '<option value="Tunai">Tunai</option>' +
      '<option value="E-Wallet">E-Wallet</option>' +
      '<option value="Tabungan">Tabungan</option>' +
      '<option value="Kartu Kredit">Kartu Kredit</option>' +
      '<option value="Lainnya">Lainnya</option>' +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Pemilik Akun *</span>' +
      '<select class="neo-input" name="id_anggota">' +
      activeMembers
        .map(
          (m) =>
            '<option value="' +
            escapeHtml(m.id_anggota) +
            '" ' +
            (m.id_anggota === defaultOwner ? 'selected' : '') +
            '>' +
            escapeHtml(m.nama) +
            '</option>'
        )
        .join('') +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Ikon / Logo Akun</span>' +
      '<select class="neo-input" name="icon_akun" data-searchable="true">' +
      iconOptions
        .map(
          (opt) =>
            '<option value="' + opt.value + '">' + escapeHtml(opt.label) + '</option>'
        )
        .join('') +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Nomor Rekening / No. E-Wallet / Catatan</span>' +
      '<input class="neo-input" name="nomor_rekening" placeholder="Mis. 1234567890 / 0812..." />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Saldo Awal (Rp)</span>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="saldo_awal" placeholder="0" value="0" />' +
      '</label>',
    onSubmit: async (fd) => {
      const nama = String(fd.get('nama_akun') || '').trim();
      const idAnggota = String(fd.get('id_anggota') || '');
      if (!nama) throw new Error('Nama akun wajib diisi.');
      if (!idAnggota) throw new Error('Pemilik akun wajib dipilih.');
      const row = await localInsert(
        'akun_keuangan',
        {
          id_anggota: idAnggota,
          nama_akun: nama,
          jenis_akun: String(fd.get('jenis_akun') || 'Rekening'),
          icon_akun: String(fd.get('icon_akun') || '').trim() || null,
          nomor_rekening: String(fd.get('nomor_rekening') || '').trim() || null,
          saldo_awal: parseRupiahInput(fd.get('saldo_awal')),
          saldo_penyesuaian: 0,
          status_aktif: true,
          is_private: false,
        },
        currentActorId || idAnggota
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openAddKategoriModal({ currentActorId = null, onSaved } = {}) {
  const categories = await getActiveRows('kategori');
  const l1Cats = categories.filter((c) => !c.parent_id && c.tipe !== 'Transfer');

  openGenericModal({
    title: 'Tambah Kategori',
    fieldsHtml:
      '<input class="neo-input" name="nama_kategori" placeholder="Nama kategori / sub kategori *" />' +
      '<select class="neo-input" name="tipe">' +
      '<option value="Pengeluaran">Pengeluaran</option>' +
      '<option value="Pemasukkan">Pemasukkan</option>' +
      '<option value="Cicilan">Cicilan</option>' +
      '</select>' +
      '<select class="neo-input" name="parent_id" data-searchable="true" data-search-placeholder="Cari kategori utama...">' +
      '<option value="">-- Kategori Utama (Lapis 1) --</option>' +
      l1Cats
        .map(
          (c) =>
            '<option value="' +
            escapeHtml(c.id_kategori) +
            '" data-cat-name="' +
            escapeHtml(c.nama_kategori) +
            '" data-cat-type="' +
            escapeHtml(c.tipe) +
            '" data-is-sub="false">' +
            escapeHtml(c.nama_kategori) +
            '</option>'
        )
        .join('') +
      '</select>',
    onSubmit: async (fd) => {
      const nama = String(fd.get('nama_kategori') || '').trim();
      if (!nama) throw new Error('Nama kategori wajib diisi.');
      const row = await localInsert(
        'kategori',
        {
          parent_id: fd.get('parent_id') ? String(fd.get('parent_id')) : null,
          nama_kategori: nama,
          tipe: String(fd.get('tipe') || 'Pengeluaran'),
          status_app: 'Aktif',
          default_budget: 0,
          pemilik_tagihan: null,
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openEditKategoriModal(kategoriRow, { currentActorId = null, onSaved } = {}) {
  if (!kategoriRow) return;
  const categories = await getActiveRows('kategori');
  const l1Cats = categories.filter(
    (c) => !c.parent_id && c.tipe !== 'Transfer' && c.id_kategori !== kategoriRow.id_kategori
  );

  openGenericModal({
    title: 'Edit Kategori',
    submitLabel: 'Simpan Perubahan',
    fieldsHtml:
      '<input class="neo-input" name="nama_kategori" placeholder="Nama kategori *" value="' +
      escapeHtml(kategoriRow.nama_kategori) +
      '" />' +
      '<select class="neo-input" name="tipe">' +
      ['Pengeluaran', 'Pemasukkan', 'Cicilan', 'Transfer']
        .map(
          (t) =>
            '<option value="' + t + '" ' + (kategoriRow.tipe === t ? 'selected' : '') + '>' + t + '</option>'
        )
        .join('') +
      '</select>' +
      '<select class="neo-input" name="parent_id" data-searchable="true" data-search-placeholder="Cari kategori utama...">' +
      '<option value="">-- Kategori Utama (Lapis 1) --</option>' +
      l1Cats
        .map(
          (c) =>
            '<option value="' +
            escapeHtml(c.id_kategori) +
            '" data-cat-name="' +
            escapeHtml(c.nama_kategori) +
            '" data-cat-type="' +
            escapeHtml(c.tipe) +
            '" data-is-sub="false" ' +
            (kategoriRow.parent_id === c.id_kategori ? 'selected' : '') +
            '>' +
            escapeHtml(c.nama_kategori) +
            '</option>'
        )
        .join('') +
      '</select>',
    onSubmit: async (fd) => {
      const nama = String(fd.get('nama_kategori') || '').trim();
      if (!nama) throw new Error('Nama kategori wajib diisi.');
      const row = await localUpdate(
        'kategori',
        kategoriRow.id_kategori,
        {
          parent_id: fd.get('parent_id') ? String(fd.get('parent_id')) : null,
          nama_kategori: nama,
          tipe: String(fd.get('tipe') || kategoriRow.tipe),
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openAddPeriodeModal({ currentActorId = null, onSaved } = {}) {
  const now = new Date();
  const ym = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const namaDefault = now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });

  openGenericModal({
    title: 'Tambah Periode Budget',
    fieldsHtml:
      '<input class="neo-input tabular-nums" name="kode_bulan_tahun" placeholder="Contoh: 2027-01" value="' +
      ym +
      '" />' +
      '<input class="neo-input" name="nama_periode" placeholder="Contoh: Januari 2027" value="' +
      escapeHtml(namaDefault) +
      '" />',
    onSubmit: async (fd) => {
      const kode = String(fd.get('kode_bulan_tahun') || '').trim();
      const nama = String(fd.get('nama_periode') || '').trim();
      if (!/^\d{4}-\d{2}$/.test(kode)) throw new Error('Format kode wajib YYYY-MM.');
      const [y, m] = kode.split('-').map(Number);
      const tglMulai = new Date(y, m - 1, 1, 0, 0, 0).toISOString();
      const tglSelesai = new Date(y, m, 0, 23, 59, 59).toISOString();

      const row = await localInsert(
        'periode_budget',
        {
          kode_bulan_tahun: kode,
          nama_periode: nama || kode,
          tgl_mulai: tglMulai,
          tgl_selesai: tglSelesai,
          is_closed: false,
          closed_at: null,
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openAddGoalModal({ currentActorId = null, onSaved } = {}) {
  const [accounts, members] = await Promise.all([
    getActiveRows('akun_keuangan'),
    getActiveRows('anggota_keluarga'),
  ]);
  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const savingsAccounts = accounts.filter((a) => a.jenis_akun === 'Tabungan' && a.status_aktif !== false);

  openGenericModal({
    title: 'Tambah Goal Tabungan',
    fieldsHtml:
      '<input class="neo-input" name="nama_goal" placeholder="Contoh: Dana Darurat, Liburan *" />' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="target_nominal" placeholder="Target nominal (Rp) *" />' +
      '<input class="neo-input tabular-nums" type="date" name="target_tanggal" />' +
      '<select class="neo-input" name="id_akun_terkait" data-searchable="true" data-search-placeholder="Cari akun atau pemilik...">' +
      '<option value="">-- Pilih Akun Tabungan (opsional) --</option>' +
      savingsAccounts
        .map((a) => {
          const owner = memberMap.get(a.id_anggota);
          const label = a.nama_akun + (owner ? ' • ' + owner : '');
          return (
            '<option value="' +
            escapeHtml(a.id_akun) +
            '" data-logo-name="' +
            escapeHtml(a.nama_akun) +
            '" data-logo-type="' +
            escapeHtml(a.jenis_akun) +
            '">' +
            escapeHtml(label) +
            '</option>'
          );
        })
        .join('') +
      '</select>',
    onSubmit: async (fd) => {
      const nama = String(fd.get('nama_goal') || '').trim();
      const target = parseRupiahInput(fd.get('target_nominal'));
      if (!nama) throw new Error('Nama goal wajib diisi.');
      if (target <= 0) throw new Error('Target nominal wajib diisi dan lebih dari 0.');
      const row = await localInsert(
        'goals_tabungan',
        {
          nama_goal: nama,
          target_nominal: target,
          nominal_terkumpul: 0,
          target_tanggal: fd.get('target_tanggal') ? String(fd.get('target_tanggal')) : null,
          id_akun_terkait: fd.get('id_akun_terkait') ? String(fd.get('id_akun_terkait')) : null,
          status: 'Berjalan',
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openAddGroceryModal({ currentActorId = null, onSaved } = {}) {
  const categories = await getActiveRows('kategori');
  const expCats = categories
    .filter((c) => c.tipe === 'Pengeluaran')
    .sort((a, b) => String(a.nama_kategori || '').localeCompare(String(b.nama_kategori || ''), 'id'));

  openGenericModal({
    title: 'Tambah Item Groceries',
    fieldsHtml:
      '<div style="display:flex; flex-direction:column; gap:6px; padding-bottom:10px; border-bottom:1px solid color-mix(in srgb, var(--shadow-dark) 22%, transparent);">' +
      '<div class="meta-text" style="font-weight:700; font-size:0.78rem;">Batch 1 • Kategori Belanja</div>' +
      '<label class="meta-text">Kategori *</label>' +
      '<select class="neo-input" name="id_kategori" data-searchable="true" data-search-placeholder="Cari kategori...">' +
      '<option value="">-- Pilih kategori --</option>' +
      buildCategoryOptionsHtml(expCats) +
      '</select>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:8px; padding-top:4px;">' +
      '<div class="meta-text" style="font-weight:700; font-size:0.78rem;">Batch 2 • Detail Barang</div>' +
      '<label class="meta-text">Nama Barang *</label>' +
      '<input class="neo-input" name="nama_barang" placeholder="Mis. Beras 5kg" />' +
      '<label class="meta-text">Jumlah</label>' +
      '<input class="neo-input" name="jumlah" placeholder="Mis. 1 sak, 2 pack" value="1" />' +
      '<label class="meta-text">Total Estimasi Harga (Rp)</label>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="estimasi_harga" placeholder="0" value="0" />' +
      '<label style="display:flex; align-items:center; gap:8px; font-size:0.875rem; margin-top:2px;">' +
      '<input type="checkbox" name="is_rutin" checked style="width:18px; height:18px;" />' +
      '<span>Barang rutin (estimasi otomatis update dari harga aktual terakhir)</span>' +
      '</label>' +
      '</div>',
    onSubmit: async (fd) => {
      const idKat = String(fd.get('id_kategori') || '');
      const nama = String(fd.get('nama_barang') || '').trim();
      if (!idKat) throw new Error('Kategori belanja wajib dipilih.');
      if (!nama) throw new Error('Nama barang wajib diisi.');
      const row = await localInsert(
        'groceries',
        {
          id_kategori: idKat,
          nama_barang: nama,
          jumlah: String(fd.get('jumlah') || '1').trim(),
          estimasi_harga: parseRupiahInput(fd.get('estimasi_harga')),
          nominal_aktual: null,
          kategori_belanja: 'Kebutuhan Dapur',
          is_rutin: fd.get('is_rutin') === 'on',
          is_checked: false,
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

const MAINTENANCE_ASSET_OPTIONS = ['Kendaraan', 'Rumah', 'Elektronik', 'Furnitur'];
export async function openAddMaintenanceModal({ currentActorId = null, onSaved } = {}) {
  const categories = await getActiveRows('kategori');
  const expCats = categories.filter((c) => c.tipe === 'Pengeluaran' || c.tipe === 'Cicilan');

  openGenericModal({
    title: 'Tambah Jadwal Maintenance',
    fieldsHtml:
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Judul Maintenance *</span>' +
      '<input class="neo-input" name="judul" placeholder="Contoh: Ganti oli motor" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Kategori Aset *</span>' +
      '<select class="neo-input" name="kategori_aset">' +
      MAINTENANCE_ASSET_OPTIONS.map(
        (aset) => '<option value="' + aset + '">' + aset + '</option>'
      ).join('') +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Tanggal Jatuh Tempo *</span>' +
      '<input class="neo-input tabular-nums" type="date" name="tgl_jatuh_tempo" value="' +
      toLocalYmd(new Date()) +
      '" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Estimasi Biaya (Rp)</span>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="estimasi_biaya" placeholder="0" value="0" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Kategori Budget *</span>' +
      '<select class="neo-input" name="id_kategori" data-searchable="true" data-search-placeholder="Cari kategori...">' +
      '<option value="">-- Pilih kategori --</option>' +
      buildCategoryOptionsHtml(expCats) +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Jadwal Pengulangan</span>' +
      '<div style="display:flex; gap:8px;">' +
      '<select class="neo-input" name="interval_satuan"><option value="Bulan">Bulan</option><option value="Hari">Hari</option><option value="Sekali">Sekali</option></select>' +
      '<input class="neo-input tabular-nums" type="number" name="interval_nilai" min="1" value="1" style="width:90px;" />' +
      '</div>' +
      '</label>',
    onSubmit: async (fd) => {
      const judul = String(fd.get('judul') || '').trim();
      const tgl = String(fd.get('tgl_jatuh_tempo') || '').trim();
      const idKat = String(fd.get('id_kategori') || '');
      if (!judul) throw new Error('Judul maintenance wajib diisi.');
      if (!tgl) throw new Error('Tanggal jatuh tempo wajib diisi.');
      if (!idKat) throw new Error('Kategori wajib dipilih agar estimasi masuk ke budget.');
      const row = await localInsert(
        'agenda_maintenance',
        {
          id_kategori: idKat,
          id_transaksi: null,
          judul,
          kategori_aset: String(fd.get('kategori_aset') || 'Umum').trim(),
          tgl_jatuh_tempo: tgl,
          interval_satuan: String(fd.get('interval_satuan') || 'Bulan'),
          interval_nilai: Math.max(1, Number(fd.get('interval_nilai') || 1)),
          estimasi_biaya: parseRupiahInput(fd.get('estimasi_biaya')),
          is_completed: false,
          completed_at: null,
          catatan: null,
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openEditMaintenanceModal(agendaRow, { currentActorId = null, onSaved } = {}) {
  if (!agendaRow) return;
  const categories = await getActiveRows('kategori');
  const expCats = categories.filter((c) => c.tipe === 'Pengeluaran' || c.tipe === 'Cicilan');

  openGenericModal({
    title: 'Edit Jadwal Maintenance',
    submitLabel: 'Simpan Perubahan',
    fieldsHtml:
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Judul Maintenance *</span>' +
      '<input class="neo-input" name="judul" placeholder="Judul maintenance" value="' +
      escapeHtml(agendaRow.judul) +
      '" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Kategori Aset *</span>' +
      '<select class="neo-input" name="kategori_aset">' +
      MAINTENANCE_ASSET_OPTIONS.map(
        (aset) =>
          '<option value="' +
          aset +
          '" ' +
          (agendaRow.kategori_aset === aset ? 'selected' : '') +
          '>' +
          aset +
          '</option>'
      ).join('') +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Tanggal Jatuh Tempo *</span>' +
      '<input class="neo-input tabular-nums" type="date" name="tgl_jatuh_tempo" value="' +
      escapeHtml(toLocalYmd(agendaRow.tgl_jatuh_tempo)) +
      '" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Estimasi Biaya (Rp)</span>' +
      '<input class="neo-input tabular-nums" type="text" data-currency="idr" name="estimasi_biaya" placeholder="0" value="' +
      escapeHtml(formatRupiahDigits(agendaRow.estimasi_biaya || 0)) +
      '" />' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Kategori Budget *</span>' +
      '<select class="neo-input" name="id_kategori" data-searchable="true" data-search-placeholder="Cari kategori...">' +
      '<option value="">-- Pilih kategori --</option>' +
      buildCategoryOptionsHtml(expCats, agendaRow.id_kategori || '') +
      '</select>' +
      '</label>' +
      '<label style="display:flex; flex-direction:column; gap:4px;">' +
      '<span class="meta-text">Jadwal Pengulangan</span>' +
      '<div style="display:flex; gap:8px;">' +
      '<select class="neo-input" name="interval_satuan">' +
      ['Bulan', 'Hari', 'Sekali']
        .map(
          (s) =>
            '<option value="' +
            s +
            '" ' +
            (agendaRow.interval_satuan === s ? 'selected' : '') +
            '>' +
            s +
            '</option>'
        )
        .join('') +
      '</select>' +
      '<input class="neo-input tabular-nums" type="number" name="interval_nilai" min="1" value="' +
      Number(agendaRow.interval_nilai || 1) +
      '" style="width:90px;" />' +
      '</div>' +
      '</label>' +
      '<label style="display:flex; align-items:center; gap:8px; font-size:0.875rem;">' +
      '<input type="checkbox" name="is_completed" ' +
      (agendaRow.is_completed ? 'checked' : '') +
      ' style="width:18px; height:18px;" />' +
      '<span>Tandai sudah selesai</span>' +
      '</label>',
    onSubmit: async (fd) => {
      const judul = String(fd.get('judul') || '').trim();
      const tgl = String(fd.get('tgl_jatuh_tempo') || '').trim();
      const idKat = String(fd.get('id_kategori') || '');
      const isCompleted = fd.get('is_completed') === 'on';
      if (!judul) throw new Error('Judul maintenance wajib diisi.');
      if (!tgl) throw new Error('Tanggal jatuh tempo wajib diisi.');
      if (!idKat) throw new Error('Kategori wajib dipilih.');
      const row = await localUpdate(
        'agenda_maintenance',
        agendaRow.id_agenda,
        {
          id_kategori: idKat,
          judul,
          kategori_aset: String(fd.get('kategori_aset') || 'Umum').trim(),
          tgl_jatuh_tempo: tgl,
          interval_satuan: String(fd.get('interval_satuan') || 'Bulan'),
          interval_nilai: Math.max(1, Number(fd.get('interval_nilai') || 1)),
          estimasi_biaya: parseRupiahInput(fd.get('estimasi_biaya')),
          is_completed: isCompleted,
          completed_at: isCompleted ? agendaRow.completed_at || new Date().toISOString() : null,
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}

export async function openAddLinkModal({ currentActorId = null, onSaved } = {}) {
  openGenericModal({
    title: 'Tambah Link Penting',
    fieldsHtml:
      '<input class="neo-input" name="judul" placeholder="Judul dokumen / tautan *" />' +
      '<input class="neo-input" type="url" name="url" placeholder="https://... *" />' +
      '<input class="neo-input" name="kategori" placeholder="Kategori (Dokumen / Pajak / Asuransi)" value="Dokumen" />' +
      '<label style="display:flex; align-items:center; gap:8px; font-size:0.875rem;">' +
      '<input type="checkbox" name="is_private" style="width:18px; height:18px;" />' +
      '<span>Link Privat (khusus saya)</span>' +
      '</label>',
    onSubmit: async (fd) => {
      const judul = String(fd.get('judul') || '').trim();
      const url = String(fd.get('url') || '').trim();
      if (!judul) throw new Error('Judul tautan wajib diisi.');
      if (!/^https?:\/\//i.test(url)) throw new Error('URL wajib diawali http:// atau https://');
      const row = await localInsert(
        'link_penting',
        {
          id_anggota: currentActorId,
          judul,
          url,
          kategori: String(fd.get('kategori') || 'Dokumen').trim(),
          is_private: fd.get('is_private') === 'on',
          catatan: null,
        },
        currentActorId
      );
      if (onSaved) await onSaved(row);
    },
  });
}
