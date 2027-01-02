import { getOutboxCount } from '../../db/outboxQueue.js';
import { getPendingConflicts } from '../../db/conflictResolver.js';
import { getCurrentUser, signInWithEmail, signOut } from '../../platform/supabaseClient.js';
import { enhanceNeoControls } from '../components/neoControls.js';
import { showNeoToast } from '../components/neoFeedback.js';
import { uiIcon } from '../components/icons.js';

const STYLE_OPTIONS = [
  { id: 'neo', label: 'Neomorphism' },
  { id: 'clay', label: 'Claymorphism' },
  { id: 'glass', label: 'Glassmorphism' },
  { id: 'minimal', label: 'Minimalist' },
];

const ACCENT_OPTIONS = [
  { id: 'burgundy', label: 'Burgundy Luxe', swatch: '#7F1D3A' },
  { id: 'honey', label: 'Honey Amber', swatch: '#B7791F' },
  { id: 'forest', label: 'Forest Fresh', swatch: '#165A43' },
  { id: 'sapphire', label: 'Deep Sapphire', swatch: '#1E3A8A' },
  { id: 'graphite', label: 'Graphite Slate', swatch: '#27303F' },
  { id: 'plum', label: 'Royal Plum', swatch: '#5B21B6' },
];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export async function renderAccountSettingsPage(
  container,
  {
    theme = 'light',
    isSyncing = false,
    onBack,
    onToggleTheme,
    onAuthChange,
    onManualSync,
    onOpenConflict,
  } = {}
) {
  const [user, outboxCount, pendingConflicts] = await Promise.all([
    getCurrentUser(),
    getOutboxCount(),
    getPendingConflicts(),
  ]);

  const currentStyle =
    document.documentElement.dataset.style || localStorage.getItem('mm2_style') || 'neo';
  const rawAccent =
    document.documentElement.dataset.accent || localStorage.getItem('mm2_accent') || 'forest';
  const currentAccent =
    rawAccent === 'ocean'
      ? 'sapphire'
      : rawAccent === 'slate'
        ? 'graphite'
        : ACCENT_OPTIONS.some((opt) => opt.id === rawAccent)
          ? rawAccent
          : 'forest';
          
  const rerender = () =>
    renderAccountSettingsPage(container, {
      theme,
      isSyncing,
      onBack,
      onToggleTheme,
      onAuthChange,
      onManualSync,
      onOpenConflict,
    });

  container.innerHTML =
    '<div class="app-shell">' +
    '<header class="page-header">' +
    '<div style="display:flex; align-items:center; gap:10px;">' +
    '<button type="button" class="neo-btn-icon" data-role="back" aria-label="Kembali">' +
    uiIcon('back', 18) +
    '</button>' +
    '<h1 class="page-title">Pengaturan Akun</h1>' +
    '</div>' +
    '<button type="button" class="theme-switch" data-role="theme" aria-label="Ganti Tema">' +
    '<span class="theme-switch-thumb">' + uiIcon(theme === 'dark' ? 'moon' : 'sun', 14) + '</span>' +
    '</button>' +
    '</header>' +
    '<section class="neo-card" style="display:flex; flex-direction:column; gap:12px;">' +
    (user
      ? '<div class="meta-text">Masuk sebagai: <strong>' + escapeHtml(user.email) + '</strong></div>' +
        '<div style="display:flex; gap:10px;">' +
        '<button type="button" class="neo-btn neo-btn-amber" data-role="sync-now" style="flex:1;" ' + (isSyncing ? 'disabled' : '') + '>' +
        '<span class="' + (isSyncing ? 'is-spinning' : '') + '" style="display:inline-flex;">' + uiIcon('sync', 16) + '</span>' +
        (isSyncing ? 'Menyinkronkan...' : 'Sync Sekarang') +
        '</button>' +
        '<button type="button" class="neo-btn" data-role="logout">Logout</button>' +
        '</div>'
      : '<form data-role="login-form" style="display:flex; flex-direction:column; gap:10px;">' +
        '<div class="meta-text">Login dengan akun Zirul / Syahla dari Supabase Auth:</div>' +
        '<input class="neo-input" type="email" name="email" placeholder="Email" required />' +
        '<input class="neo-input" type="password" name="password" placeholder="Password" required />' +
        '<button type="submit" class="neo-btn neo-btn-amber">Masuk &amp; Sync</button>' +
        '<div class="meta-text" data-role="auth-msg" style="color:var(--expense-text);"></div>' +
        '</form>') +
    '</section>' +
    '<section class="neo-card" style="display:flex; flex-direction:column; gap:12px;">' +
    '<div class="section-header" style="margin:0;"><span>Tampilan &amp; Tema</span></div>' +
    '<div style="display:flex; flex-direction:column; gap:6px;">' +
    '<div class="meta-text" style="font-weight:600;">Gaya UI (Style)</div>' +
    '<div class="chip-row">' +
    STYLE_OPTIONS.map(
      (opt) =>
        '<button type="button" class="neo-chip ' +
        (currentStyle === opt.id ? 'active' : '') +
        '" data-style-opt="' +
        opt.id +
        '">' +
        escapeHtml(opt.label) +
        '</button>'
    ).join('') +
    '</div>' +
    '</div>' +
    '<div style="display:flex; flex-direction:column; gap:6px;">' +
    '<div class="meta-text" style="font-weight:600;">Palet Warna (Accent)</div>' +
    '<div class="chip-row">' +
    ACCENT_OPTIONS.map(
      (opt) =>
        '<button type="button" class="neo-chip ' +
        (currentAccent === opt.id ? 'active' : '') +
        '" data-accent-opt="' +
        opt.id +
        '" style="gap:6px;">' +
        '<span style="width:10px; height:10px; border-radius:50%; flex-shrink:0; background:' +
        opt.swatch +
        ';"></span>' +
        escapeHtml(opt.label) +
        '</button>'
    ).join('') +
    '</div>' +
    '</div>' +
    '</section>' +
    '<section class="neo-card" style="display:flex; flex-direction:column; gap:10px;">' +
    '<div class="section-header" style="margin:0;"><span>Status Lokal &amp; Konflik</span><span class="meta-text tabular-nums">' + outboxCount + ' outbox</span></div>' +
    '<div class="meta-text">' +
    (navigator.onLine ? 'Status jaringan: Online' : 'Status jaringan: Offline') +
    '</div>' +
    (pendingConflicts.length === 0
      ? '<div class="meta-text">Tidak ada konflik yang menunggu pilihan.</div>'
      : pendingConflicts
          .map(
            (c) =>
              '<div class="conflict-banner">' +
              '<div><strong style="font-size:0.875rem;">' + escapeHtml(c.table_name) + '</strong></div>' +
              '<button type="button" class="neo-btn neo-btn-amber" data-conflict-id="' + escapeHtml(c.id_conflict) + '">Tinjau</button>' +
              '</div>'
          )
          .join('')) +
    '</section>' +
    '</div>';

  enhanceNeoControls(container);

  container.querySelector('[data-role="back"]')?.addEventListener('click', () => {
    if (onBack) onBack();
  });
  container.querySelector('[data-role="theme"]')?.addEventListener('click', () => {
    if (onToggleTheme) onToggleTheme();
  });
  for (const btn of container.querySelectorAll('[data-style-opt]')) {
    btn.addEventListener('click', () => {
      const nextStyle = btn.dataset.styleOpt;
      document.documentElement.dataset.style = nextStyle;
      localStorage.setItem('mm2_style', nextStyle);
      rerender();
    });
  }
  for (const btn of container.querySelectorAll('[data-accent-opt]')) {
    btn.addEventListener('click', () => {
      const nextAccent = btn.dataset.accentOpt;
      document.documentElement.dataset.accent = nextAccent;
      localStorage.setItem('mm2_accent', nextAccent);
      rerender();
    });
  }
  container.querySelector('[data-role="sync-now"]')?.addEventListener('click', async () => {
    if (onManualSync) await onManualSync();
  });
  container.querySelector('[data-role="logout"]')?.addEventListener('click', async () => {
    await signOut();
    showNeoToast('Berhasil logout.', { type: 'success' });
    if (onAuthChange) await onAuthChange();
    rerender();
  });
  container.querySelector('[data-role="login-form"]')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgEl = container.querySelector('[data-role="auth-msg"]');
    const fd = new FormData(e.target);
    try {
      await signInWithEmail(String(fd.get('email')), String(fd.get('password')));
      showNeoToast('Berhasil masuk, memulai sinkronisasi...', { type: 'success' });
      if (onAuthChange) await onAuthChange();
      if (onManualSync) await onManualSync();
      rerender();
    } catch (err) {
      msgEl.textContent = err?.message || 'Login gagal.';
    }
  });
  for (const btn of container.querySelectorAll('[data-conflict-id]')) {
    btn.addEventListener('click', () => {
      const target = pendingConflicts.find((c) => c.id_conflict === btn.dataset.conflictId);
      if (target && onOpenConflict) onOpenConflict(target);
    });
  }
}