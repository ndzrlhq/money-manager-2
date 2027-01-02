import './ui/styles/tokens.css';
import './ui/styles/components.css';

import { getCurrentUser } from './platform/supabaseClient.js';
import { getActiveRows } from './db/dexieClient.js';
import { syncAll, startRealtimeListeners } from './db/syncEngine.js';
import { ensureUpcomingPeriods } from './domain/budgetEngine.js';
import { mountBottomNav } from './ui/components/bottomNav.js';
import { openConflictModal } from './ui/components/conflictModal.js';
import { openTransactionForm } from './ui/components/transactionForm.js';
import { openTransactionDetailModal } from './ui/components/transactionDetailModal.js';
import { renderBerandaPage, resetBerandaPrivacy } from './ui/pages/berandaPage.js';
import { renderTransaksiPage } from './ui/pages/transaksiPage.js';
import { renderBudgetPage } from './ui/pages/budgetPage.js';
import { renderLainnyaPage } from './ui/pages/lainnyaPage.js';
import { renderAccountDetailPage } from './ui/pages/accountDetailPage.js';
import { renderWalletsPage } from './ui/pages/walletsPage.js';
import { renderAccountSettingsPage } from './ui/pages/accountSettingsPage.js';
import { showNeoToast } from './ui/components/neoFeedback.js';

const THEME_KEY = 'mm2_theme';

const contentEl = document.getElementById('app-content');
const navRootEl = document.getElementById('bottom-nav-root');

let currentTheme = localStorage.getItem(THEME_KEY) || 'light';
let currentTab = 'beranda';
let currentActorId = null;
let selectedAccountId = null;
let showAccountSettings = false;
let showWalletsPage = false;
let walletsInitialTab = 'Aktif';
let isSyncing = false;

function applyTheme(theme) {
  currentTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);
  document.documentElement.setAttribute('data-style', localStorage.getItem('mm2_style') || 'neo');
  document.documentElement.setAttribute('data-accent', localStorage.getItem('mm2_accent') || 'forest');
  localStorage.setItem(THEME_KEY, currentTheme);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', currentTheme === 'dark' ? '#18201D' : '#E8ECF0');
  }
}

function toggleTheme() {
  applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  renderActiveTab();
}

async function resolveCurrentActorId() {
  const user = await getCurrentUser();
  if (!user) return null;

  const members = await getActiveRows('anggota_keluarga');
  const match = members.find((m) => m.auth_user_id === user.id);
  return match?.id_anggota ?? null;
}

async function handleManualSync() {
  if (isSyncing) return;
  if (!navigator.onLine) {
    showNeoToast('Sedang offline. Perubahan disimpan lokal di antrean.', { type: 'warning' });
    return;
  }
  const user = await getCurrentUser();
  if (!user) {
    showNeoToast('Belum login. Buka ikon Akun untuk masuk & sync.', { type: 'warning' });
    return;
  }
  isSyncing = true;
  renderActiveTab();
  try {
    const res = await syncAll();
    console.info('[MM2] Hasil sinkronisasi:', res);
    currentActorId = await resolveCurrentActorId();
    await ensureUpcomingPeriods({ actorId: currentActorId });
    if (res?.error) {
      showNeoToast('Sync gagal: ' + (res.error.message || res.error), { type: 'error' });
    } else {
      showNeoToast('Sinkronisasi selesai.', { type: 'success' });
    }
  } catch (err) {
    showNeoToast('Sync gagal: ' + (err?.message || 'Terjadi kesalahan.'), { type: 'error' });
  } finally {
    isSyncing = false;
    renderActiveTab();
  }
}

function handleOpenConflict(conflictRow) {
  openConflictModal(conflictRow, {
    currentActorId,
    onResolved: () => renderActiveTab(),
  });
}

async function handleAfterLocalMutation() {
  renderActiveTab();
  if (navigator.onLine) {
    await syncAll();
    renderActiveTab();
  }
}

async function renderActiveTab() {
  if (showAccountSettings) {
    await renderAccountSettingsPage(contentEl, {
      theme: currentTheme,
      isSyncing,
      onBack: () => {
        showAccountSettings = false;
        renderActiveTab();
      },
      onToggleTheme: toggleTheme,
      onAuthChange: async () => {
        currentActorId = await resolveCurrentActorId();
      },
      onManualSync: handleManualSync,
      onOpenConflict: handleOpenConflict,
    });
    return;
  }
  if (selectedAccountId) {
    await renderAccountDetailPage(contentEl, {
      accountId: selectedAccountId,
      currentActorId,
      theme: currentTheme,
      onToggleTheme: toggleTheme,
      onBack: () => {
        selectedAccountId = null;
        renderActiveTab();
      },
      onAfterMutate: handleAfterLocalMutation,
    });
    return;
  }
  if (showWalletsPage) {
    await renderWalletsPage(contentEl, {
      initialTab: walletsInitialTab,
      currentActorId,
      onBack: () => {
        showWalletsPage = false;
        renderActiveTab();
      },
      onOpenAccount: (accountId) => {
        selectedAccountId = accountId;
        renderActiveTab();
      },
      onAfterMutate: handleAfterLocalMutation,
    });
    return;
  }
  if (currentTab === 'beranda') {
    await renderBerandaPage(contentEl, {
      currentActorId,
      theme: currentTheme,
      onToggleTheme: toggleTheme,
      onManualSync: handleManualSync,
      isSyncing,
      onOpenAccountSettings: () => {
        showAccountSettings = true;
        renderActiveTab();
      },
      onOpenConflict: handleOpenConflict,
      onOpenAccount: (accountId) => {
        selectedAccountId = accountId;
        renderActiveTab();
      },
      onOpenWallets: (tabKey) => {
        walletsInitialTab = tabKey || 'Aktif';
        showWalletsPage = true;
        renderActiveTab();
      },
      onOpenTx: (txId) => {
        if (txId) {
          openTransactionDetailModal(txId, {
            currentActorId,
            onAfterMutate: handleAfterLocalMutation,
          });
          return;
        }
        currentTab = 'transaksi';
        navController.setActiveTab('transaksi');
        renderActiveTab();
      },
      onQuickAction: (actionType) => {
        openTransactionForm({
          mode: actionType || 'Pengeluaran',
          currentActorId,
          onSaved: handleAfterLocalMutation,
        });
      },
      onQuickAddDate: (ymd, actionType) => {
        openTransactionForm({
          mode: actionType || 'Pengeluaran',
          defaultDateYmd: ymd,
          currentActorId,
          onSaved: handleAfterLocalMutation,
        });
      },
    });
    return;
  }

  if (currentTab === 'transaksi') {
    await renderTransaksiPage(contentEl, {
      currentActorId,
      theme: currentTheme,
      onToggleTheme: toggleTheme,
      onAfterMutate: handleAfterLocalMutation,
    });
    return;
  }

  if (currentTab === 'budget') {
    await renderBudgetPage(contentEl, {
      currentActorId,
      theme: currentTheme,
      onToggleTheme: toggleTheme,
      onAfterMutate: handleAfterLocalMutation,
    });
    return;
  }

  await renderLainnyaPage(contentEl, {
    currentActorId,
    theme: currentTheme,
    onToggleTheme: toggleTheme,
    onAuthChange: async () => {
      currentActorId = await resolveCurrentActorId();
    },
    onManualSync: handleManualSync,
    onOpenConflict: handleOpenConflict,
  });
}

const navController = mountBottomNav(navRootEl, {
  initialTab: currentTab,
  onTabChange: (tabId) => {
    currentTab = tabId;
    selectedAccountId = null;
    showAccountSettings = false;
    showWalletsPage = false;
    if (tabId !== 'beranda') resetBerandaPrivacy();
    renderActiveTab();
  },
  onQuickAction: (actionType) => {
    openTransactionForm({
      mode: actionType,
      currentActorId,
      onSaved: handleAfterLocalMutation,
    });
  },
});

async function bootstrap() {
  applyTheme(currentTheme);

  // Daftarkan Service Worker di mode produksi (build dist/)
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch((err) => {
      console.warn('[SW] Gagal mendaftarkan Service Worker:', err);
    });
  }

  // Render lokal instan dari IndexedDB (<50 ms)
  currentActorId = await resolveCurrentActorId();
  await ensureUpcomingPeriods({ actorId: currentActorId });
  await renderActiveTab();

  // Aktifkan Realtime & sinkronisasi latar belakang
  startRealtimeListeners({
    onConflictChange: () => renderActiveTab(),
    onDataChange: () => renderActiveTab(),
  });

  if (navigator.onLine) {
    syncAll().then(async () => {
      currentActorId = await resolveCurrentActorId();
      renderActiveTab();
    });
  }
}

bootstrap();