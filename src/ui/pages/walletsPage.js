import { getActiveRows } from '../../db/dexieClient.js';
import {
  formatRupiah,
  calculateAccountBalances,
  groupBalances,
} from '../../domain/balanceCalculator.js';
import { uiIcon, getAccountLogoHtml } from '../components/icons.js';
import { openAddAkunModal } from '../components/masterCrudModals.js';

const TYPE_ORDER = {
  Rekening: 0,
  Tunai: 1,
  'E-Wallet': 2,
  Tabungan: 3,
  'Kartu Kredit': 4,
};

const OWNER_AVATAR_COLORS = [
  '#0F766E',
  '#B45309',
  '#4338CA',
  '#BE123C',
  '#15803D',
  '#6D28D9',
  '#0369A1',
  '#334155',
];

const DEFAULT_BRAND_BY_TYPE = {
  Rekening: '#1E3A8A',
  Tunai: '#15803D',
  'E-Wallet': '#0284C7',
  Tabungan: '#165A43',
  'Kartu Kredit': '#4C3494',
};

let activeWalletTab = 'Aktif';
let lastInitialTab = null;
let searchQuery = '';
let expandedWalletId = null;
let hideWalletBalance = true;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getOwnerInitial(ownerName) {
  const s = String(ownerName || '').trim();
  return s ? s.charAt(0).toUpperCase() : '?';
}

function getOwnerAvatarColor(key) {
  const str = String(key || 'default');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return OWNER_AVATAR_COLORS[hash % OWNER_AVATAR_COLORS.length];
}

function resolveBrandColor(akun) {
  const raw = String(akun.warna_brand || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  const name = String(akun.nama_akun || '').toLowerCase();
  if (name.includes('pocket bca')) return '#034EA2';
  if (name.includes('bca')) return '#0066AE';
  if (name.includes('tabunganku bni')) return '#C2410C';
  if (name.includes('bni')) return '#E2531D';
  if (name.includes('gopay')) return '#0097B8';
  if (name.includes('ovo')) return '#4C3494';
  if (name.includes('shoppee') || name.includes('shopee')) return '#D94126';
  if (name.includes('flazz')) return '#0284C7';
  if (name.includes('cash') || name.includes('tunai') || name.includes('kas')) return '#15803D';
  return DEFAULT_BRAND_BY_TYPE[akun.jenis_akun] || '#165A43';
}

function notchCapSvg(fill) {
  return (
    '<svg class="wallet-cap-svg" viewBox="0 0 360 22" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M0,22 L0,18 Q0,0 20,0 L118,0 Q130,0 134,8 Q138,15 150,15 L210,15 Q222,15 226,8 Q230,0 242,0 L340,0 Q360,0 360,18 L360,22 Z" fill="' +
    escapeHtml(fill) +
    '" />' +
    '</svg>'
  );
}

function sortAccountsStrict(list, memberMap) {
  return [...list].sort((a, b) => {
    const ta = TYPE_ORDER[a.jenis_akun] ?? 9;
    const tb = TYPE_ORDER[b.jenis_akun] ?? 9;
    if (ta !== tb) return ta - tb;
    const na = String(a.nama_akun || '').localeCompare(String(b.nama_akun || ''), 'id');
    if (na !== 0) return na;
    return String(memberMap.get(a.id_anggota) || '').localeCompare(
      String(memberMap.get(b.id_anggota) || ''),
      'id'
    );
  });
}

export async function renderWalletsPage(
  container,
  {
    initialTab = 'Aktif',
    currentActorId = null,
    onBack,
    onOpenAccount,
    onAfterMutate,
  } = {}
) {
  if (initialTab && initialTab !== lastInitialTab) {
    activeWalletTab = initialTab;
    lastInitialTab = initialTab;
    expandedWalletId = null;
    searchQuery = '';
  }

  const [members, accounts, transactions] = await Promise.all([
    getActiveRows('anggota_keluarga'),
    getActiveRows('akun_keuangan'),
    getActiveRows('transaksi'),
  ]);

  const memberMap = new Map(members.map((m) => [m.id_anggota, m.nama]));
  const accountsWithBalance = calculateAccountBalances(accounts, transactions, {
    currentActorId,
  });
  const grouped = groupBalances(accountsWithBalance);

  const baseAccounts = sortAccountsStrict(
    [
      ...grouped.aktifAccounts,
      ...grouped.tabunganAccounts,
      ...grouped.kartuKreditAccounts,
    ],
    memberMap
  );

  const labelMap = {
    Aktif: 'Total Saldo Aktif',
    Tabungan: 'Total Tabungan',
    'Kartu Kredit': 'Total Kartu Kredit',
    Semua: 'Total Semua Akun',
  };

  const maskIfHidden = (txt) => (hideWalletBalance ? 'Rp •••••••' : txt);
  const isGlass = document.documentElement.getAttribute('data-style') === 'glass';

  container.innerHTML =
    '<div class="app-shell wallet-clean-shell">' +
    '<header class="wallet-header">' +
    '<button type="button" class="neo-btn-icon" data-role="wallet-back" aria-label="Kembali">' +
    uiIcon('chevronLeft', 18) +
    '</button>' +
    '<div style="display:flex; align-items:center; gap:8px;">' +
    '<button type="button" class="neo-btn-icon' +
    (hideWalletBalance ? ' is-active' : '') +
    '" data-role="wallet-eye" aria-label="Sembunyikan Saldo">' +
    uiIcon(hideWalletBalance ? 'eyeOff' : 'eye', 17) +
    '</button>' +
    '<button type="button" class="wallet-add-btn" data-role="wallet-add-akun">' +
    uiIcon('plus', 13) +
    ' Tambah' +
    '</button>' +
    '</div>' +
    '</header>' +
    '<div class="wallet-clean-hero">' +
    '<div class="wallet-clean-label">' +
    'Total Saldo' +
    '</div>' +
    '<div class="wallet-clean-amount tabular-nums" data-role="wallet-total-amt"></div>' +
    '</div>' +
    '<div class="wallet-section-row">' +
    '<h1 class="wallet-section-title">My Wallets</h1>' +
    '<div class="wallet-search-box">' +
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
    '<input type="search" class="wallet-search-input" data-role="wallet-search" placeholder="Cari akun, nama, tipe..." value="' +
    escapeHtml(searchQuery) +
    '" />' +
    '</div>' +
    '</div>' +
    '<div data-role="wallet-deck-host"></div>' +
    '</div>';

  const totalEl = container.querySelector('[data-role="wallet-total-amt"]');
  const deckHost = container.querySelector('[data-role="wallet-deck-host"]');
  const searchInput = container.querySelector('[data-role="wallet-search"]');

  const renderDeck = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? baseAccounts
      : baseAccounts.filter((a) => {
          const nama = String(a.nama_akun || '').toLowerCase();
          const owner = String(memberMap.get(a.id_anggota) || '').toLowerCase();
          const tipe = String(a.jenis_akun || '').toLowerCase();
          return nama.includes(q) || owner.includes(q) || tipe.includes(q);
        });

    const totalSaldo = filtered.reduce(
      (sum, a) => sum + Number(a.saldo_terhitung || 0),
      0
    );
    if (totalEl) totalEl.textContent = maskIfHidden(formatRupiah(totalSaldo));

    if (!deckHost) return;
    if (filtered.length === 0) {
      deckHost.innerHTML =
        '<div class="wallet-empty">' +
        (q
          ? 'Tidak ada akun yang cocok dengan <strong>' + escapeHtml(searchQuery) + '</strong>.'
          : 'Belum ada akun di kategori <strong>' + escapeHtml(activeWalletTab) + '</strong>.') +
        (!q
          ? '<div style="margin-top:12px;"><button type="button" class="wallet-add-btn" data-role="wallet-empty-add">' +
            uiIcon('plus', 13) +
            ' Tambah Akun</button></div>'
          : '') +
        '</div>';

      deckHost
        .querySelector('[data-role="wallet-empty-add"]')
        ?.addEventListener('click', () => {
          openAddAkunModal({
            currentActorId,
            onSaved: () => {
              if (onAfterMutate) onAfterMutate();
              else renderWalletsPage(container, { initialTab: activeWalletTab, currentActorId, onBack, onOpenAccount, onAfterMutate });
            },
          });
        });
      return;
    }

    deckHost.innerHTML =
      '<div class="wallet-deck">' +
      filtered
        .map((a, idx) => {
          const ownerName = memberMap.get(a.id_anggota) || 'Bersama';
          const ownerInit = getOwnerInitial(ownerName);
          const brand = resolveBrandColor(a);
          const fill = isGlass ? brand + 'E6' : brand;
          const isOpen = expandedWalletId === a.id_akun;
          const noRek = a.nomor_rekening ? escapeHtml(a.nomor_rekening) : '-';
          return (
            '<div class="wallet-slot' +
            (isOpen ? ' is-open' : '') +
            '" data-wallet-id="' +
            escapeHtml(a.id_akun) +
            '" style="z-index:' +
            (idx + 1) +
            ';">' +
            notchCapSvg(fill) +
            '<div class="wallet-body" style="background:' +
            escapeHtml(fill) +
            ';">' +
            '<div class="wallet-main-row">' +
            '<div class="wallet-left">' +
            '<div class="wallet-logo-badge">' +
            getAccountLogoHtml(a.nama_akun, a.jenis_akun, 36) +
            '</div>' +
            '<div class="wallet-info">' +
            '<div class="wallet-name">' +
            escapeHtml(a.nama_akun) +
            '</div>' +
            '<div class="wallet-meta">' +
            '<span class="wallet-owner-dot" style="background:' +
            getOwnerAvatarColor(a.id_anggota || ownerName) +
            ';">' +
            escapeHtml(ownerInit) +
            '</span>' +
            escapeHtml(ownerName) +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="wallet-right">' +
            '<div class="wallet-bal tabular-nums">' +
            maskIfHidden(formatRupiah(a.saldo_terhitung)) +
            '</div>' +
            '<div class="wallet-type-tag">' +
            escapeHtml(a.jenis_akun) +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="wallet-expand">' +
            '<div class="wallet-expand-inner">' +
            '<div class="wallet-expand-content">' +
            '<div class="wallet-stats-row">' +
            '<div class="wallet-stat">' +
            '<div class="wallet-stat-label">Pemilik</div>' +
            '<div class="wallet-stat-val">' +
            escapeHtml(ownerName) +
            '</div>' +
            '</div>' +
            '<div class="wallet-stat">' +
            '<div class="wallet-stat-label">Nomor Rekening</div>' +
            '<div class="wallet-stat-val tabular-nums">' +
            noRek +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="wallet-actions-row">' +
            '<button type="button" class="wallet-btn-detail" data-wallet-detail="' +
            escapeHtml(a.id_akun) +
            '">Lihat Detail Transaksi Akun →</button>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '</div>'
          );
        })
        .join('') +
      '</div>';

    for (const slot of deckHost.querySelectorAll('[data-wallet-id]')) {
      slot.addEventListener('click', (e) => {
        const detailBtn = e.target.closest('[data-wallet-detail]');
        if (detailBtn) {
          e.stopPropagation();
          if (onOpenAccount) onOpenAccount(detailBtn.dataset.walletDetail);
          return;
        }
        const id = slot.dataset.walletId;
        expandedWalletId = expandedWalletId === id ? null : id;
        for (const s of deckHost.querySelectorAll('[data-wallet-id]')) {
          s.classList.toggle('is-open', s.dataset.walletId === expandedWalletId);
        }
      });
    }
  };

  renderDeck();

  container.querySelector('[data-role="wallet-back"]')?.addEventListener('click', () => {
    lastInitialTab = null;
    if (onBack) onBack();
  });

  container.querySelector('[data-role="wallet-eye"]')?.addEventListener('click', (e) => {
    hideWalletBalance = !hideWalletBalance;
    e.currentTarget.classList.toggle('is-active', hideWalletBalance);
    e.currentTarget.innerHTML = uiIcon(hideWalletBalance ? 'eyeOff' : 'eye', 17);
    renderDeck();
  });

  container.querySelector('[data-role="wallet-add-akun"]')?.addEventListener('click', () => {
    openAddAkunModal({
      currentActorId,
      onSaved: () => {
        if (onAfterMutate) onAfterMutate();
        else renderWalletsPage(container, { initialTab: activeWalletTab, currentActorId, onBack, onOpenAccount, onAfterMutate });
      },
    });
  });

  searchInput?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    expandedWalletId = null;
    renderDeck();
  });
}