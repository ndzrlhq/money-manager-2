/**
 * 5-Slot Neomorphic Floating Dock + Integrated Right FAB Speed Dial (v1.5)
 * Referensi: doc/design-v1-5.md Bagian 4
 */

const TABS = [
  {
    id: 'beranda',
    label: 'Beranda',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V19a1 1 0 0 0 1 1h4.5v-5.5h3V20H18a1 1 0 0 0 1-1V9.5"/></svg>`,
  },
  {
    id: 'transaksi',
    label: 'Transaksi',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/></svg>`,
  },
  {
    id: 'budget',
    label: 'Budget',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9v9Z"/><path d="M15.5 3.7A9 9 0 0 1 20.3 8.5H15.5Z"/></svg>`,
  },
  {
    id: 'lainnya',
    label: 'Lainnya',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  },
];

const SPEED_DIAL_ACTIONS = [
  {
    id: 'Bayar Tagihan',
    label: 'Bayar Tagihan',
    color: 'var(--brand-amber)',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/></svg>`,
  },
  {
    id: 'Transfer',
    label: 'Transfer',
    color: 'var(--transfer-text)',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4-4 4"/><path d="M3 7h18"/><path d="M7 21l-4-4 4-4"/><path d="M21 17H3"/></svg>`,
  },
  {
    id: 'Pemasukkan',
    label: 'Pemasukkan',
    color: 'var(--income-text)',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>`,
  },
  {
    id: 'Pengeluaran',
    label: 'Pengeluaran',
    color: 'var(--expense-text)',
    icon: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>`,
  },
];

/**
 * Merender Floating Dock 5-Slot beserta Speed Dial FAB ke container yang diberikan.
 * Mengembalikan controller { setActiveTab, closeSpeedDial, destroy }.
 */
export function mountBottomNav(container, { initialTab = 'beranda', onTabChange, onQuickAction } = {}) {
  let activeTab = initialTab;
  let isSpeedDialOpen = false;

  const root = document.createElement('div');
  root.innerHTML = `
    <div class="speed-dial-backdrop" data-role="backdrop"></div>

    <div class="speed-dial-menu" data-role="menu" aria-hidden="true">
      ${SPEED_DIAL_ACTIONS.map(
        (action) => `
        <button type="button" class="speed-dial-item" data-action="${action.id}">
          <span class="speed-dial-label">${action.label}</span>
          <span class="speed-dial-circle" style="color: ${action.color}">
            ${action.icon}
          </span>
        </button>
      `
      ).join('')}
    </div>

    <div class="floating-dock-wrap">
      <nav class="floating-dock is-center-fab" aria-label="Navigasi Utama">
        ${TABS.slice(0, 2)
          .map(
            (tab) =>
              '<button type="button" class="dock-tab ' +
              (tab.id === activeTab ? 'active' : '') +
              '" data-tab="' + tab.id +
              '" aria-label="' + tab.label +
              '" aria-current="' + (tab.id === activeTab ? 'page' : 'false') + '">' +
              tab.icon +
              '<span class="dock-label">' + tab.label + '</span>' +
              '</button>'
          )
          .join('')}

        <button
          type="button"
          class="dock-fab is-center"
          data-role="fab"
          aria-label="Tambah transaksi"
          aria-expanded="false"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
            <path d="M12 5v14"/>
            <path d="M5 12h14"/>
          </svg>
        </button>

        ${TABS.slice(2, 4)
          .map(
            (tab) =>
              '<button type="button" class="dock-tab ' +
              (tab.id === activeTab ? 'active' : '') +
              '" data-tab="' + tab.id +
              '" aria-label="' + tab.label +
              '" aria-current="' + (tab.id === activeTab ? 'page' : 'false') + '">' +
              tab.icon +
              '<span class="dock-label">' + tab.label + '</span>' +
              '</button>'
          )
          .join('')}
      </nav>
    </div>
  `;

  container.appendChild(root);

  const backdrop = root.querySelector('[data-role="backdrop"]');
  const menu = root.querySelector('[data-role="menu"]');
  const fab = root.querySelector('[data-role="fab"]');
  const tabButtons = Array.from(root.querySelectorAll('[data-tab]'));
  const actionButtons = Array.from(root.querySelectorAll('[data-action]'));

  function setSpeedDial(open) {
    isSpeedDialOpen = Boolean(open);
    backdrop.classList.toggle('is-open', isSpeedDialOpen);
    menu.classList.toggle('is-open', isSpeedDialOpen);
    menu.setAttribute('aria-hidden', String(!isSpeedDialOpen));
    fab.classList.toggle('is-open', isSpeedDialOpen);
    fab.setAttribute('aria-expanded', String(isSpeedDialOpen));
  }

  function setActiveTab(tabId) {
    activeTab = tabId;
    for (const btn of tabButtons) {
      const isActive = btn.dataset.tab === tabId;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    }
  }

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.tab;
      setSpeedDial(false);
      setActiveTab(nextTab);
      if (onTabChange) onTabChange(nextTab);
    });
  }

  fab.addEventListener('click', () => {
    setSpeedDial(!isSpeedDialOpen);
  });

  backdrop.addEventListener('click', () => {
    setSpeedDial(false);
  });

  for (const btn of actionButtons) {
    btn.addEventListener('click', () => {
      const actionType = btn.dataset.action;
      setSpeedDial(false);
      if (onQuickAction) onQuickAction(actionType);
    });
  }

  return {
    setActiveTab,
    closeSpeedDial: () => setSpeedDial(false),
    destroy: () => root.remove(),
  };
}