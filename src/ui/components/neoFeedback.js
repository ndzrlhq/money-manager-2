import { uiIcon } from './icons.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function getToastContainer() {
  let container = document.querySelector('.neo-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'neo-toast-container';
    document.body.appendChild(container);
  }
  return container;
}

/**
 * Menampilkan notifikasi toast neomorphic di bagian atas layar.
 */
export function showNeoToast(message, { type = 'info', duration = 2800 } = {}) {
  const container = getToastContainer();
  const icons = {
    success: '<span style="color:var(--income-text);display:inline-flex;">' + uiIcon('check', 18) + '</span>',
    error: '<span style="color:var(--expense-text);display:inline-flex;">' + uiIcon('alert', 18) + '</span>',
    warning: '<span style="color:var(--brand-amber);display:inline-flex;">' + uiIcon('lock', 18) + '</span>',
    info: '<span style="color:var(--transfer-text);display:inline-flex;">' + uiIcon('info', 18) + '</span>',
  };

  const toast = document.createElement('div');
  toast.className = 'neo-toast is-' + type;
  toast.setAttribute('role', 'status');
  toast.innerHTML =
    '<span>' +
    (icons[type] || icons.info) +
    '</span>' +
    '<span style="flex:1;">' +
    escapeHtml(message) +
    '</span>';

  container.appendChild(toast);

  const dismiss = () => {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 180);
  };

  const timer = setTimeout(dismiss, duration);
  toast.addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
  });
}

/**
 * Modal alert neomorphic sebagai pengganti window.alert().
 */
export function neoAlert({
  title = 'Informasi',
  message = '',
  buttonLabel = 'Mengerti',
  icon = uiIcon('info', 18),
} = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML =
      '<div class="modal-card" role="alertdialog" aria-modal="true" style="max-width:380px;">' +
      '<div style="display:flex; align-items:center; gap:10px;">' +
      '<div class="squircle-icon" style="flex:0 0 40px; width:40px; height:40px;">' +
      icon +
      '</div>' +
      '<h2 class="page-title" style="font-size:1.05rem;">' +
      escapeHtml(title) +
      '</h2>' +
      '</div>' +
      '<div class="neo-mini-panel" style="font-size:0.875rem; line-height:1.5; color:var(--text-primary);">' +
      escapeHtml(message) +
      '</div>' +
      '<button type="button" class="neo-btn neo-btn-amber" data-role="ok">' +
      escapeHtml(buttonLabel) +
      '</button>' +
      '</div>';

    document.body.appendChild(backdrop);

    const close = () => {
      backdrop.remove();
      resolve();
    };

    backdrop.querySelector('[data-role="ok"]')?.addEventListener('click', close);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
  });
}

/**
 * Modal konfirmasi neomorphic sebagai pengganti window.confirm().
 */
export function neoConfirm({
  title = 'Konfirmasi',
  message = '',
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML =
      '<div class="modal-card" role="alertdialog" aria-modal="true" style="max-width:390px;">' +
      '<div style="display:flex; align-items:center; gap:10px;">' +
      '<div class="squircle-icon" style="flex:0 0 40px; width:40px; height:40px;' +
      (danger ? ' color:var(--expense-text);' : ' color:var(--nav-active-accent);') +
      '">' +
      (danger ? uiIcon('trash', 18) : uiIcon('help', 18)) +
      '</div>' +
      '<h2 class="page-title" style="font-size:1.05rem;">' +
      escapeHtml(title) +
      '</h2>' +
      '</div>' +
      '<div class="neo-mini-panel" style="font-size:0.875rem; line-height:1.5; color:var(--text-primary);">' +
      escapeHtml(message) +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">' +
      '<button type="button" class="neo-btn" data-role="cancel">' +
      escapeHtml(cancelLabel) +
      '</button>' +
      '<button type="button" class="neo-btn ' +
      (danger ? 'neo-btn-danger' : 'neo-btn-amber') +
      '" data-role="confirm">' +
      escapeHtml(confirmLabel) +
      '</button>' +
      '</div>' +
      '</div>';

    document.body.appendChild(backdrop);

    const finish = (result) => {
      backdrop.remove();
      resolve(result);
    };

    backdrop.querySelector('[data-role="cancel"]')?.addEventListener('click', () => finish(false));
    backdrop.querySelector('[data-role="confirm"]')?.addEventListener('click', () => finish(true));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) finish(false);
    });
  });
}
