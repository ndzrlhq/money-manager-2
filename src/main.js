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

const THEME_KEY = 'mm2_theme';

const contentEl = document.getElementById('app-content');
const navRootEl = document.getElementById('bottom-nav-root');

let currentTheme = localStorage.getItem(THEME_KEY) || 'light';
let currentTab = 'beranda';
let currentActorId = null;
let selectedAccountId = null;

function applyTheme(theme) {
  currentTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', currentTheme);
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
  const res = await syncAll();
  console.info('[MM2] Hasil sinkronisasi:', res);
  currentActorId = await resolveCurrentActorId();
  await ensureUpcomingPeriods({ actorId: currentActorId });
  renderActiveTab();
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
  if (currentTab === 'beranda') {
    await renderBerandaPage(contentEl, {
      currentActorId,
      theme: currentTheme,
      onToggleTheme: toggleTheme,
      onManualSync: handleManualSync,
      onOpenConflict: handleOpenConflict,
      onOpenAccount: (accountId) => {
        selectedAccountId = accountId;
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
      onQuickAddDate: (ymd) => {
        openTransactionForm({
          mode: 'Pengeluaran',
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
    navigator.serviceWorker.register('/sw.js').catch((err) => {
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