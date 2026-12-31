import bcaLogo from '../../assets/logos/bca.svg';
import briLogo from '../../assets/logos/bri.svg';
import mandiriLogo from '../../assets/logos/mandiri.svg';
import bsiLogo from '../../assets/logos/bsi.svg';
import ovoLogo from '../../assets/logos/ovo.svg';
import danaLogo from '../../assets/logos/dana.svg';
import shopeepayLogo from '../../assets/logos/shopeepay.svg';
import linkajaLogo from '../../assets/logos/linkaja.svg';
import cashLogo from '../../assets/logos/cash.svg';

const SVG_PATHS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  sync: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/>',
  wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  bank: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
  bill: '<path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 3 2 3-2 3 2 3-2V4a2 2 0 0 0-2-2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/>',
  expense: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  income: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
  transfer: '<path d="M7 10h14l-4-4"/><path d="M17 14H3l4 4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  coffee: '<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>',
  car: '<path d="M14 16H9m10 0h3v-3.15a1 1 0 0 0-.84-.99L16 11l-2.7-3.6a1 1 0 0 0-.8-.4H5.24a2 2 0 0 0-1.8 1.1l-.8 1.63A6 6 0 0 0 2 12.42V16h2"/><circle cx="6.5" cy="16.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  bag: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  gift: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  gamepad: '<line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><line x1="15" y1="13" x2="15.01" y2="13"/><line x1="18" y1="11" x2="18.01" y2="11"/><rect x="2" y="6" width="20" height="12" rx="2"/>',
  cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  droplet: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  rice: '<path d="M4 13a8 8 0 0 0 16 0H4z"/><path d="M7 13a5 5 0 0 1 10 0"/><path d="M12 4v2M9 5l1 2M15 5l-1 2"/>',
  apple: '<path d="M12 6.5c-2.5-2-6.5-.5-6.5 4.2 0 4.8 3.2 9.3 6.5 9.3s6.5-4.5 6.5-9.3c0-4.7-4-6.2-6.5-4.2z"/><path d="M12 6.5c0-2 1.2-3.5 3-3.5"/>',
  paw: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
  sparkles: '<path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9z"/><path d="M19 3v4M17 5h4"/>',
  baby: '<circle cx="12" cy="12" r="9"/><path d="M9 10h.01M15 10h.01"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/><path d="M12 3c-1 1.2-1 2.4 0 3"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>',
  piggy: '<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/>',
  trending: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  scale: '<line x1="12" y1="3" x2="12" y2="21"/><path d="M5 7h14"/><path d="M3 13l2-6 2 6a2.5 2.5 0 0 1-4 0z"/><path d="M17 13l2-6 2 6a2.5 2.5 0 0 1-4 0z"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
};

export function uiIcon(name, size = 18, className = '') {
  const path = SVG_PATHS[name] || SVG_PATHS.tag;
  const cls = className ? ' class="' + className + '"' : '';
  return (
    '<svg' +
    cls +
    ' width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    path +
    '</svg>'
  );
}

const LOCAL_LOGO_ASSETS = [
  { match: 'flazz', label: 'Flazz', bg: '#0A74B8', fg: '#FFFFFF' },
  { match: 'tapcash', label: 'TapCash', bg: '#F15A23', fg: '#FFFFFF' },
  { match: 'bca', src: bcaLogo, alt: 'BCA' },
  { match: 'bni', label: 'BNI', bg: '#F15A23', fg: '#FFFFFF' },
  { match: 'bri', src: briLogo, alt: 'BRI' },
  { match: 'mandiri', src: mandiriLogo, alt: 'Mandiri' },
  { match: 'bsi', src: bsiLogo, alt: 'BSI' },
  { match: 'gopay', label: 'GP', bg: '#00AED6', fg: '#FFFFFF' },
  { match: 'ovo', src: ovoLogo, alt: 'OVO' },
  { match: 'dana', src: danaLogo, alt: 'DANA' },
  { match: 'shopee', src: shopeepayLogo, alt: 'ShopeePay' },
  { match: 'shoppee', src: shopeepayLogo, alt: 'ShopeePay' },
  { match: 'linkaja', src: linkajaLogo, alt: 'LinkAja' },
  { match: 'cash', src: cashLogo, alt: 'Cash' },
  { match: 'tunai', src: cashLogo, alt: 'Tunai' },
  { match: 'kas', src: cashLogo, alt: 'Kas' },
];

export function getAccountLogoHtml(namaAkun = '', jenisAkun = '', size = 36) {
  const key = String(namaAkun).toLowerCase();
  const found = LOCAL_LOGO_ASSETS.find((item) => key.includes(item.match));

  if (found?.src) {
    return (
      '<span class="neo-account-logo-badge" style="width:' +
      size +
      'px;height:' +
      size +
      'px;">' +
      '<img src="' +
      found.src +
      '" alt="' +
      found.alt +
      '" class="neo-account-logo-img" />' +
      '</span>'
    );
  }

  if (found?.label) {
    const fontSize = found.label.length >= 5 ? '8px' : found.label.length >= 4 ? '9px' : '10px';
    return (
      '<span style="display:inline-flex;align-items:center;justify-content:center;box-shadow:var(--neo-raised-sm);border:var(--surface-border);' +
      'width:' +
      size +
      'px;height:' +
      size +
      'px;border-radius:11px;' +
      'background:' +
      found.bg +
      ';color:' +
      found.fg +
      ';font-size:' +
      fontSize +
      ';font-weight:800;letter-spacing:0.2px;flex-shrink:0;">' +
      found.label +
      '</span>'
    );
  }

  const fallback =
    jenisAkun === 'Rekening' || jenisAkun === 'Tabungan'
      ? 'bank'
      : jenisAkun === 'Tunai'
      ? 'wallet'
      : 'card';
  return (
    '<span class="squircle-icon" style="width:' +
    size +
    'px;height:' +
    size +
    'px;">' +
    uiIcon(fallback, Math.round(size * 0.5)) +
    '</span>'
  );
}

export function getCategoryIconName(namaKategori = '', tipe = '') {
  const k = String(namaKategori).toLowerCase();
  if (k.includes('penyesuaian saldo')) return 'scale';
  if (tipe === 'Transfer' || k.includes('transfer')) return 'transfer';
  if (k.includes('tabung') || k.includes('saving') || k.includes('darurat')) return 'piggy';
  if (k.includes('invest') || k.includes('reksa') || k.includes('saham') || k.includes('emas')) return 'trending';
  if (k.includes('gaji') || k.includes('bonus') || k.includes('freelance') || k.includes('usaha')) return 'briefcase';
  if (tipe === 'Pemasukkan' || k.includes('pemasukkan') || k.includes('dividen') || k.includes('bunga')) return 'income';
  if (k.includes('peliharaan') || k.includes('kucing') || k.includes('pet') || k.includes('hewan')) return 'paw';
  if (k.includes('galon') || k.includes('air minum') || k.includes('pdam') || k.includes('air')) return 'droplet';
  if (k.includes('beras') || k.includes('sembako') || k.includes('pokok')) return 'rice';
  if (k.includes('buah') || k.includes('sayur') || k.includes('bumbu')) return 'apple';
  if (k.includes('kopi') || k.includes('cafe') || k.includes('minum')) return 'coffee';
  if (k.includes('makan') || k.includes('dapur') || k.includes('masak') || k.includes('jajan') || k.includes('snack') || k.includes('lauk')) return 'food';
  if (k.includes('transport') || k.includes('bensin') || k.includes('motor') || k.includes('mobil') || k.includes('parkir') || k.includes('tol') || k.includes('ojek') || k.includes('grab') || k.includes('gojek')) return 'car';
  if (k.includes('libur') || k.includes('travel') || k.includes('hotel') || k.includes('tiket') || k.includes('pesawat')) return 'plane';
  if (k.includes('anak') || k.includes('bayi') || k.includes('popok') || k.includes('susu')) return 'baby';
  if (k.includes('orang tua') || k.includes('ortu') || k.includes('keluarga')) return 'users';
  if (k.includes('skincare') || k.includes('kecantikan') || k.includes('kosmetik') || k.includes('grooming') || k.includes('salon') || k.includes('cukur')) return 'sparkles';
  if (k.includes('olahraga') || k.includes('gym') || k.includes('fitness')) return 'dumbbell';
  if (k.includes('baju') || k.includes('pakaian') || k.includes('laundry') || k.includes('fashion')) return 'shirt';
  if (k.includes('rumah') || k.includes('sewa') || k.includes('kontrak') || k.includes('kos')) return 'home';
  if (k.includes('wifi') || k.includes('internet') || k.includes('indihome') || k.includes('biznet')) return 'wifi';
  if (k.includes('pulsa') || k.includes('paket data') || k.includes('hp') || k.includes('telepon')) return 'phone';
  if (k.includes('listrik') || k.includes('pln') || k.includes('token') || k.includes('gas')) return 'bolt';
  if (k.includes('kesehatan') || k.includes('obat') || k.includes('dokter') || k.includes('bpjs') || k.includes('asuransi') || k.includes('klinik')) return 'heart';
  if (k.includes('cicil') || k.includes('later') || k.includes('pinjam') || k.includes('kredivo') || k.includes('yup') || k.includes('kredit') || k.includes('kpr')) return 'bill';
  if (k.includes('subs') || k.includes('langganan') || k.includes('netflix') || k.includes('spotify') || k.includes('youtube')) return 'repeat';
  if (k.includes('game') || k.includes('hiburan') || k.includes('nonton') || k.includes('bioskop') || k.includes('hobi') || k.includes('happiness')) return 'gamepad';
  if (k.includes('pajak') || k.includes('admin') || k.includes('biaya') || k.includes('iuran')) return 'shield';
  if (k.includes('hadiah') || k.includes('kado') || k.includes('sedekah') || k.includes('zakat') || k.includes('infaq') || k.includes('donasi')) return 'gift';
  if (k.includes('pendidikan') || k.includes('sekolah') || k.includes('kursus') || k.includes('buku')) return 'book';
  if (k.includes('belanja') || k.includes('kebutuhan') || k.includes('grocer') || k.includes('rumah tangga')) return 'bag';
  if (k.includes('maintenance') || k.includes('servis') || k.includes('oli') || k.includes('perawatan')) return 'wrench';
  return 'tag';
}

export function getCategoryIconHtml(namaKategori = '', tipe = '', size = 34) {
  const iconName = getCategoryIconName(namaKategori, tipe);
  const color =
    tipe === 'Pemasukkan'
      ? 'var(--income-text)'
      : tipe === 'Transfer'
      ? 'var(--transfer-text)'
      : tipe === 'Cicilan'
      ? 'var(--brand-amber)'
      : 'var(--text-primary)';
  return (
    '<span class="squircle-icon" style="width:' +
    size +
    'px;height:' +
    size +
    'px;color:' +
    color +
    ';">' +
    uiIcon(iconName, Math.round(size * 0.5)) +
    '</span>'
  );
}
