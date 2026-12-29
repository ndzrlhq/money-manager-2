import { toLocalYmd } from '../../domain/budgetEngine.js';
import { getAccountLogoHtml, getCategoryIconHtml, uiIcon } from './icons.js';
const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS_ID = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/**
 * Mengubah string nominal berformat ("10.000.000") menjadi angka bersih (10000000).
 */
export function parseRupiahInput(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const digits = String(value ?? '').replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

/**
 * Memformat angka/string digit menjadi pemisah ribuan titik ("10.000.000").
 */
export function formatRupiahDigits(value) {
  const digits = String(value ?? '').replace(/[^\d]/g, '');
  if (!digits) return '';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Number(digits));
}

function formatDateLabelId(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return 'Pilih tanggal...';
  const [y, m, d] = ymd.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  if (Number.isNaN(dateObj.getTime())) return 'Pilih tanggal...';
  return dateObj.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeLabelId(dtLocal) {
  if (!dtLocal || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(dtLocal)) return 'Pilih waktu...';
  const [datePart, timePart] = dtLocal.split('T');
  return `${formatDateLabelId(datePart)} • ${timePart.slice(0, 5)}`;
}

function closeAllPopovers(exceptEl = null) {
  for (const menu of document.querySelectorAll('.neo-select-menu.is-open')) {
    if (menu !== exceptEl) {
      menu.classList.remove('is-open');
      menu.previousElementSibling?.classList.remove('is-open');
    }
  }
  for (const pop of document.querySelectorAll('.neo-date-popover.is-open')) {
    if (pop !== exceptEl) {
      pop.classList.remove('is-open');
      pop.previousElementSibling?.classList.remove('is-open');
    }
  }
}

let globalListenersBound = false;
function ensureGlobalListeners() {
  if (globalListenersBound) return;
  globalListenersBound = true;

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target.closest('.neo-select-wrap') && !target.closest('.neo-date-wrap')) {
      closeAllPopovers();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllPopovers();
    }
  });
}

function buildOptionVisualPrefix(opt) {
  if (!opt?.value) return '';
  if (opt.dataset?.logoName) {
    return getAccountLogoHtml(opt.dataset.logoName, opt.dataset.logoType || '', 24);
  }
  if (opt.dataset?.catName) {
    return getCategoryIconHtml(opt.dataset.catName, opt.dataset.catType || '', 24);
  }
  return '';
}

/**
 * Mengupgrade semua <select class="neo-input"> menjadi dropdown neomorphic custom
 * dengan dukungan logo akun, ikon kategori + subkategori, dan fast search.
 */
export function enhanceNeoSelects(root = document) {
  ensureGlobalListeners();

  for (const select of root.querySelectorAll('select.neo-input')) {
    if (select.dataset.neoEnhanced === '1') continue;
    select.dataset.neoEnhanced = '1';

    const isSearchable = select.dataset.searchable === 'true';

    const wrap = document.createElement('div');
    wrap.className = 'neo-select-wrap';
    if (select.style.width === 'auto') {
      wrap.classList.add('is-inline');
    }

    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('neo-native-hidden');
    select.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'neo-input neo-select-trigger';
    if (select.style.minHeight) trigger.style.minHeight = select.style.minHeight;
    if (select.style.fontSize) trigger.style.fontSize = select.style.fontSize;
    if (select.style.padding) trigger.style.padding = select.style.padding;

    const valueWrap = document.createElement('span');
    valueWrap.className = 'neo-select-value';
    valueWrap.style.display = 'inline-flex';
    valueWrap.style.alignItems = 'center';
    valueWrap.style.gap = '8px';

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 24 24');
    chevron.setAttribute('fill', 'none');
    chevron.setAttribute('stroke', 'currentColor');
    chevron.setAttribute('stroke-width', '2.2');
    chevron.setAttribute('stroke-linecap', 'round');
    chevron.setAttribute('stroke-linejoin', 'round');
    chevron.classList.add('neo-select-chevron');
    chevron.innerHTML = '<polyline points="6 9 12 15 18 9"></polyline>';

    trigger.appendChild(valueWrap);
    trigger.appendChild(chevron);

    const menu = document.createElement('div');
    menu.className = 'neo-select-menu';
    menu.setAttribute('role', 'listbox');

    let searchInput = null;
    if (isSearchable) {
      const searchWrap = document.createElement('div');
      searchWrap.className = 'neo-select-search-wrap';
      searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'neo-input neo-select-search';
      searchInput.placeholder = select.dataset.searchPlaceholder || 'Ketik untuk mencari...';
      searchInput.addEventListener('click', (e) => e.stopPropagation());
      searchInput.addEventListener('input', () => renderOptions(searchInput.value));
      searchWrap.appendChild(searchInput);
      menu.appendChild(searchWrap);
    }

    const optionsListEl = document.createElement('div');
    optionsListEl.style.display = 'flex';
    optionsListEl.style.flexDirection = 'column';
    optionsListEl.style.gap = '4px';
    menu.appendChild(optionsListEl);

    function renderTrigger() {
      const selectedOpt = select.selectedOptions[0] || select.options[0];
      const label = selectedOpt ? selectedOpt.textContent : 'Pilih...';
      const prefixHtml = buildOptionVisualPrefix(selectedOpt);
      valueWrap.innerHTML = prefixHtml
        ? prefixHtml + '<span style="overflow:hidden;text-overflow:ellipsis;"></span>'
        : '';
      if (prefixHtml) {
        valueWrap.querySelector('span:last-child').textContent = label;
      } else {
        valueWrap.textContent = label;
      }
      valueWrap.classList.toggle('is-placeholder', !select.value);
    }

    function renderOptions(filterQuery = '') {
      const q = filterQuery.trim().toLowerCase();
      optionsListEl.innerHTML = '';

      let matchCount = 0;
      for (const opt of select.options) {
        const text = opt.textContent || '';
        if (q && opt.value && !text.toLowerCase().includes(q)) continue;
        if (q && !opt.value) continue;

        matchCount += 1;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'neo-select-option';
        if (opt.value === select.value) {
          item.classList.add('is-selected');
        }
        const isSub = opt.dataset?.isSub === 'true';
        const isMainCat = Boolean(opt.dataset?.catName) && !isSub && Boolean(opt.value);
        if (isSub) {
          item.classList.add('is-sub');
        }
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.value === select.value ? 'true' : 'false');

        const leftWrap = document.createElement('span');
        leftWrap.style.display = 'inline-flex';
        leftWrap.style.alignItems = 'center';
        leftWrap.style.gap = '8px';
        leftWrap.style.minWidth = '0';
        leftWrap.style.flex = '1';

        const prefixHtml = buildOptionVisualPrefix(opt);
        if (prefixHtml) {
          const iconHolder = document.createElement('span');
          iconHolder.style.display = 'inline-flex';
          iconHolder.style.flexShrink = '0';
          iconHolder.innerHTML = prefixHtml;
          leftWrap.appendChild(iconHolder);
        }

        const textSpan = document.createElement('span');
        textSpan.textContent = text;
        textSpan.style.overflow = 'hidden';
        textSpan.style.textOverflow = 'ellipsis';
        if (isMainCat) textSpan.style.fontWeight = '700';
        leftWrap.appendChild(textSpan);

        item.appendChild(leftWrap);

        if (isMainCat) {
          const badge = document.createElement('span');
          badge.className = 'neo-cat-badge is-main';
          badge.textContent = 'Utama';
          item.appendChild(badge);
        } else if (isSub) {
          const badge = document.createElement('span');
          badge.className = 'neo-cat-badge';
          badge.textContent = 'Sub';
          item.appendChild(badge);
        }

        if (opt.value === select.value) {
          const check = document.createElement('span');
          check.style.display = 'inline-flex';
          check.innerHTML = uiIcon('check', 14);
          item.appendChild(check);
        }

        item.addEventListener('click', () => {
          const changed = select.value !== opt.value;
          select.value = opt.value;
          renderTrigger();
          renderOptions(searchInput ? searchInput.value : '');
          menu.classList.remove('is-open');
          trigger.classList.remove('is-open');
          if (changed) {
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });

        optionsListEl.appendChild(item);
      }

      if (matchCount === 0) {
        const empty = document.createElement('div');
        empty.className = 'meta-text';
        empty.style.padding = '8px 12px';
        empty.textContent = 'Tidak ada pilihan yang cocok.';
        optionsListEl.appendChild(empty);
      }
    }

    trigger.addEventListener('click', () => {
      const willOpen = !menu.classList.contains('is-open');
      closeAllPopovers(willOpen ? menu : null);
      menu.classList.toggle('is-open', willOpen);
      trigger.classList.toggle('is-open', willOpen);
      if (willOpen) {
        if (searchInput) {
          searchInput.value = '';
          renderOptions('');
          setTimeout(() => searchInput.focus(), 20);
        }
        menu.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });

    select.addEventListener('change', () => {
      renderTrigger();
      renderOptions(searchInput ? searchInput.value : '');
    });

    wrap.appendChild(trigger);
    wrap.appendChild(menu);
    renderTrigger();
    renderOptions('');
  }
}

/**
 * Mengupgrade semua <input type="date" class="neo-input"> menjadi date picker neomorphic.
 */
export function enhanceNeoDatePickers(root = document) {
  ensureGlobalListeners();

  for (const input of root.querySelectorAll('input[type="date"].neo-input')) {
    if (input.dataset.neoEnhanced === '1') continue;
    input.dataset.neoEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'neo-date-wrap';

    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    input.classList.add('neo-native-hidden');
    input.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'neo-input neo-date-trigger tabular-nums';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'neo-select-value';

    const calIconWrap = document.createElement('span');
    calIconWrap.style.display = 'inline-flex';
    calIconWrap.style.color = 'var(--text-secondary)';
    calIconWrap.innerHTML = uiIcon('calendar', 18);

    trigger.appendChild(labelSpan);
    trigger.appendChild(calIconWrap);

    const popover = document.createElement('div');
    popover.className = 'neo-date-popover';

    const todayYmd = toLocalYmd(new Date());
    let viewYear = new Date().getFullYear();
    let viewMonth = new Date().getMonth();

    function syncViewToValue() {
      if (input.value && /^\d{4}-\d{2}-\d{2}$/.test(input.value)) {
        const [y, m] = input.value.split('-').map(Number);
        viewYear = y;
        viewMonth = m - 1;
      }
    }

    function updateTriggerLabel() {
      labelSpan.textContent = formatDateLabelId(input.value);
      labelSpan.classList.toggle('is-placeholder', !input.value);
    }

    function renderCalendar() {
      const firstDay = new Date(viewYear, viewMonth, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

      let cellsHtml = '';
      for (let i = 0; i < startOffset; i += 1) {
        cellsHtml += '<div class="neo-date-cell is-empty"></div>';
      }

      for (let day = 1; day <= daysInMonth; day += 1) {
        const ymd =
          viewYear +
          '-' +
          String(viewMonth + 1).padStart(2, '0') +
          '-' +
          String(day).padStart(2, '0');
        const classes = ['neo-date-cell', 'tabular-nums'];
        if (ymd === todayYmd) classes.push('is-today');
        if (ymd === input.value) classes.push('is-selected');
        cellsHtml +=
          '<button type="button" class="' +
          classes.join(' ') +
          '" data-ymd="' +
          ymd +
          '">' +
          day +
          '</button>';
      }

      popover.innerHTML =
        '<div class="neo-date-header">' +
        '<button type="button" class="neo-date-nav-btn" data-cal-nav="-1" aria-label="Bulan sebelumnya">' +
        uiIcon('chevronLeft', 16) +
        '</button>' +
        '<span class="neo-date-month-label">' +
        MONTH_NAMES_ID[viewMonth] +
        ' ' +
        viewYear +
        '</span>' +
        '<button type="button" class="neo-date-nav-btn" data-cal-nav="1" aria-label="Bulan berikutnya">' +
        uiIcon('chevronRight', 16) +
        '</button>' +
        '</div>' +
        '<div class="heatmap-weekdays" style="margin-bottom:0;">' +
        WEEKDAYS_ID.map((w) => '<span>' + w + '</span>').join('') +
        '</div>' +
        '<div class="neo-date-grid">' +
        cellsHtml +
        '</div>' +
        '<div class="neo-date-footer">' +
        '<button type="button" class="neo-btn neo-date-footer-btn" data-cal-today>Hari Ini</button>' +
        (!input.required
          ? '<button type="button" class="neo-btn neo-date-footer-btn" data-cal-clear>Kosongkan</button>'
          : '') +
        '<button type="button" class="neo-btn neo-date-footer-btn" data-cal-close>Tutup</button>' +
        '</div>';

      popover.querySelectorAll('[data-cal-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.dataset.calNav);
          viewMonth += delta;
          if (viewMonth < 0) {
            viewMonth = 11;
            viewYear -= 1;
          } else if (viewMonth > 11) {
            viewMonth = 0;
            viewYear += 1;
          }
          renderCalendar();
        });
      });

      popover.querySelectorAll('[data-ymd]').forEach((cell) => {
        cell.addEventListener('click', () => {
          input.value = cell.dataset.ymd;
          updateTriggerLabel();
          popover.classList.remove('is-open');
          trigger.classList.remove('is-open');
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        });
      });

      popover.querySelector('[data-cal-today]')?.addEventListener('click', () => {
        input.value = todayYmd;
        syncViewToValue();
        updateTriggerLabel();
        popover.classList.remove('is-open');
        trigger.classList.remove('is-open');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });

      popover.querySelector('[data-cal-clear]')?.addEventListener('click', () => {
        input.value = '';
        updateTriggerLabel();
        popover.classList.remove('is-open');
        trigger.classList.remove('is-open');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
      });

      popover.querySelector('[data-cal-close]')?.addEventListener('click', () => {
        popover.classList.remove('is-open');
        trigger.classList.remove('is-open');
      });
    }

    trigger.addEventListener('click', () => {
      const willOpen = !popover.classList.contains('is-open');
      closeAllPopovers(willOpen ? popover : null);
      if (willOpen) {
        syncViewToValue();
        renderCalendar();
      }
      popover.classList.toggle('is-open', willOpen);
      trigger.classList.toggle('is-open', willOpen);
      if (willOpen) {
        popover.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });

    input.addEventListener('change', updateTriggerLabel);

    wrap.appendChild(trigger);
    wrap.appendChild(popover);
    syncViewToValue();
    updateTriggerLabel();
  }
}

/**
 * Mengupgrade semua <input type="datetime-local" class="neo-input"> menjadi
 * date+time picker neomorphic berformat Indonesia.
 */
export function enhanceNeoDateTimePickers(root = document) {
  ensureGlobalListeners();

  for (const input of root.querySelectorAll('input[type="datetime-local"].neo-input')) {
    if (input.dataset.neoEnhanced === '1') continue;
    input.dataset.neoEnhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'neo-date-wrap';

    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    input.classList.add('neo-native-hidden');
    input.tabIndex = -1;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'neo-input neo-date-trigger tabular-nums';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'neo-select-value';

    const iconWrap = document.createElement('span');
    iconWrap.style.display = 'inline-flex';
    iconWrap.style.color = 'var(--text-secondary)';
    iconWrap.innerHTML = uiIcon('clock', 18);

    trigger.appendChild(labelSpan);
    trigger.appendChild(iconWrap);

    const popover = document.createElement('div');
    popover.className = 'neo-date-popover';

    const todayYmd = toLocalYmd(new Date());
    let viewYear = new Date().getFullYear();
    let viewMonth = new Date().getMonth();

    function getDatePart() {
      return (input.value || '').split('T')[0] || todayYmd;
    }

    function getTimeParts() {
      const timeStr = (input.value || '').split('T')[1] || '00:00';
      const [hh, mm] = timeStr.slice(0, 5).split(':');
      return {
        hh: String(hh || '00').padStart(2, '0'),
        mm: String(mm || '00').padStart(2, '0'),
      };
    }

    function setParts(ymd, hh, mm) {
      const safeH = String(Math.max(0, Math.min(23, Number(hh) || 0))).padStart(2, '0');
      const safeM = String(Math.max(0, Math.min(59, Number(mm) || 0))).padStart(2, '0');
      input.value = `${ymd}T${safeH}:${safeM}`;
      updateTriggerLabel();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function syncViewToValue() {
      const d = getDatePart();
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        const [y, m] = d.split('-').map(Number);
        viewYear = y;
        viewMonth = m - 1;
      }
    }

    function updateTriggerLabel() {
      labelSpan.textContent = formatDateTimeLabelId(input.value);
      labelSpan.classList.toggle('is-placeholder', !input.value);
    }

    function renderPopover() {
      const activeDate = getDatePart();
      const { hh, mm } = getTimeParts();
      const firstDay = new Date(viewYear, viewMonth, 1);
      const startOffset = (firstDay.getDay() + 6) % 7;
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

      let cellsHtml = '';
      for (let i = 0; i < startOffset; i += 1) {
        cellsHtml += '<div class="neo-date-cell is-empty"></div>';
      }

      for (let day = 1; day <= daysInMonth; day += 1) {
        const ymd = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const classes = ['neo-date-cell', 'tabular-nums'];
        if (ymd === todayYmd) classes.push('is-today');
        if (ymd === activeDate) classes.push('is-selected');
        cellsHtml += `<button type="button" class="${classes.join(' ')}" data-ymd="${ymd}">${day}</button>`;
      }

      popover.innerHTML =
        '<div class="neo-date-header">' +
        '<button type="button" class="neo-date-nav-btn" data-cal-nav="-1" aria-label="Bulan sebelumnya">' +
        uiIcon('chevronLeft', 16) +
        '</button>' +
        '<span class="neo-date-month-label">' +
        MONTH_NAMES_ID[viewMonth] +
        ' ' +
        viewYear +
        '</span>' +
        '<button type="button" class="neo-date-nav-btn" data-cal-nav="1" aria-label="Bulan berikutnya">' +
        uiIcon('chevronRight', 16) +
        '</button>' +
        '</div>' +
        '<div class="heatmap-weekdays" style="margin-bottom:0;">' +
        WEEKDAYS_ID.map((w) => '<span>' + w + '</span>').join('') +
        '</div>' +
        '<div class="neo-date-grid">' +
        cellsHtml +
        '</div>' +
        '<div class="neo-datetime-time-row">' +
        '<span class="meta-text">Jam Transaksi</span>' +
        '<div class="neo-time-inputs">' +
        '<input type="text" inputmode="numeric" maxlength="2" class="neo-time-box tabular-nums" data-time-hh value="' +
        hh +
        '" aria-label="Jam" />' +
        '<strong>:</strong>' +
        '<input type="text" inputmode="numeric" maxlength="2" class="neo-time-box tabular-nums" data-time-mm value="' +
        mm +
        '" aria-label="Menit" />' +
        '</div>' +
        '</div>' +
        '<div class="neo-date-footer">' +
        '<button type="button" class="neo-btn neo-date-footer-btn" data-cal-now>Sekarang</button>' +
        '<button type="button" class="neo-btn neo-date-footer-btn" data-cal-close>Selesai</button>' +
        '</div>';

      popover.querySelectorAll('[data-cal-nav]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const delta = Number(btn.dataset.calNav);
          viewMonth += delta;
          if (viewMonth < 0) {
            viewMonth = 11;
            viewYear -= 1;
          } else if (viewMonth > 11) {
            viewMonth = 0;
            viewYear += 1;
          }
          renderPopover();
        });
      });

      const hhInput = popover.querySelector('[data-time-hh]');
      const mmInput = popover.querySelector('[data-time-mm]');
      const syncTimeInputs = () => {
        setParts(getDatePart(), hhInput.value, mmInput.value);
      };
      hhInput?.addEventListener('change', () => {
        syncTimeInputs();
        hhInput.value = getTimeParts().hh;
      });
      mmInput?.addEventListener('change', () => {
        syncTimeInputs();
        mmInput.value = getTimeParts().mm;
      });

      popover.querySelectorAll('[data-ymd]').forEach((cell) => {
        cell.addEventListener('click', () => {
          setParts(cell.dataset.ymd, hhInput?.value || hh, mmInput?.value || mm);
          renderPopover();
        });
      });

      popover.querySelector('[data-cal-now]')?.addEventListener('click', () => {
        const now = new Date();
        setParts(toLocalYmd(now), now.getHours(), now.getMinutes());
        syncViewToValue();
        renderPopover();
      });

      popover.querySelector('[data-cal-close]')?.addEventListener('click', () => {
        syncTimeInputs();
        popover.classList.remove('is-open');
        trigger.classList.remove('is-open');
      });
    }

    trigger.addEventListener('click', () => {
      const willOpen = !popover.classList.contains('is-open');
      closeAllPopovers(willOpen ? popover : null);
      if (willOpen) {
        syncViewToValue();
        renderPopover();
      }
      popover.classList.toggle('is-open', willOpen);
      trigger.classList.toggle('is-open', willOpen);
      if (willOpen) {
        popover.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });

    input.addEventListener('change', updateTriggerLabel);

    wrap.appendChild(trigger);
    wrap.appendChild(popover);
    syncViewToValue();
    updateTriggerLabel();
  }
}

/**
 * Mencegah scroll mouse mengubah nilai input[type="number"] secara tidak sengaja
 * dan menyetel inputmode yang sesuai untuk mobile keypad.
 */
export function enhanceNeoNumberInputs(root = document) {
  for (const input of root.querySelectorAll('input[type="number"].neo-input')) {
    if (input.dataset.neoEnhanced === '1') continue;
    input.dataset.neoEnhanced = '1';

    if (!input.getAttribute('inputmode')) {
      const step = input.getAttribute('step') || '';
      input.setAttribute('inputmode', step.includes('.') ? 'decimal' : 'numeric');
    }

    input.addEventListener(
      'wheel',
      (e) => {
        if (document.activeElement === input) {
          e.preventDefault();
        }
      },
      { passive: false }
    );
  }
}

/**
 * Memformat input nominal (data-currency="idr") dengan pemisah ribuan "." saat mengetik.
 */
export function enhanceNeoCurrencyInputs(root = document) {
  for (const input of root.querySelectorAll('input[data-currency="idr"].neo-input')) {
    if (input.dataset.neoCurrencyEnhanced === '1') continue;
    input.dataset.neoCurrencyEnhanced = '1';
    input.setAttribute('inputmode', 'numeric');

    if (input.value) {
      input.value = formatRupiahDigits(input.value);
    }

    input.addEventListener('input', () => {
      const formatted = formatRupiahDigits(input.value);
      if (input.value !== formatted) {
        input.value = formatted;
      }
    });
  }
}

/**
 * Terapkan seluruh peningkatan kontrol neomorphic pada subtree DOM tertentu.
 */
export function enhanceNeoControls(root = document) {
  enhanceNeoSelects(root);
  enhanceNeoDatePickers(root);
  enhanceNeoDateTimePickers(root);
  enhanceNeoNumberInputs(root);
  enhanceNeoCurrencyInputs(root);
}
