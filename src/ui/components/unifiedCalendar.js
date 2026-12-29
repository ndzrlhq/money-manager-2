import { formatRupiah } from '../../domain/balanceCalculator.js';
import { toLocalYmd } from '../../domain/budgetEngine.js';
import { uiIcon } from './icons.js';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Merender Kalender Terpadu (Tagihan/Cicilan + Agenda Maintenance) ke container.
 */
export function renderUnifiedCalendarCard(
  container,
  {
    year = new Date().getFullYear(),
    monthIndex = new Date().getMonth(),
    upcomingBills = [],
    maintenanceAgendas = [],
  } = {}
) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const leadingEmptyCells = (firstWeekday + 6) % 7;
  const prefix = String(year) + '-' + String(monthIndex + 1).padStart(2, '0') + '-';
  const todayYmd = toLocalYmd(new Date());

  const billsByDate = new Map();
  for (const b of upcomingBills) {
    const ymd = toLocalYmd(b.tgl_jatuh_tempo);
    if (!ymd || !ymd.startsWith(prefix)) continue;
    if (!billsByDate.has(ymd)) billsByDate.set(ymd, []);
    billsByDate.get(ymd).push(b);
  }

  const maintByDate = new Map();
  for (const m of maintenanceAgendas) {
    if (m.is_deleted) continue;
    const ymd = toLocalYmd(m.tgl_jatuh_tempo);
    if (!ymd || !ymd.startsWith(prefix)) continue;
    if (!maintByDate.has(ymd)) maintByDate.set(ymd, []);
    maintByDate.get(ymd).push(m);
  }

  const emptyCells = Array.from({ length: leadingEmptyCells })
    .map(() => '<div class="heatmap-cell is-empty"></div>')
    .join('');

  const dayCells = Array.from({ length: daysInMonth })
    .map((_, idx) => {
      const day = idx + 1;
      const ymd = prefix + String(day).padStart(2, '0');
      const hasBill = billsByDate.has(ymd);
      const hasMaint = maintByDate.has(ymd);
      const cls = 'heatmap-cell tabular-nums' + (ymd === todayYmd ? ' is-today' : '');

      const dots =
        hasBill || hasMaint
          ? '<div class="cal-dot-row">' +
            (hasBill ? '<span class="cal-dot bill"></span>' : '') +
            (hasMaint ? '<span class="cal-dot maint"></span>' : '') +
            '</div>'
          : '';

      return '<button type="button" class="' + cls + '" data-cal-ymd="' + ymd + '">' + day + dots + '</button>';
    })
    .join('');

  const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });

  const card = document.createElement('section');
  card.className = 'neo-card';
  card.style.display = 'flex';
  card.style.flexDirection = 'column';
  card.style.gap = '10px';
  card.innerHTML =
    '<div style="display:flex; justify-content:space-between; align-items:center;">' +
    '<div>' +
    '<div style="font-size:0.9375rem; font-weight:600;">Kalender Terpadu</div>' +
    '<div class="meta-text">' + monthLabel + '</div>' +
    '</div>' +
    '<div style="display:flex; gap:10px; font-size:0.75rem;" class="meta-text">' +
    '<span><span class="cal-dot bill" style="display:inline-block; vertical-align:middle; margin-right:4px;"></span>Tagihan</span>' +
    '<span><span class="cal-dot maint" style="display:inline-block; vertical-align:middle; margin-right:4px;"></span>Maint.</span>' +
    '</div>' +
    '</div>' +
    '<div class="heatmap-weekdays">' +
    WEEKDAYS.map((w) => '<span>' + w + '</span>').join('') +
    '</div>' +
    '<div class="heatmap-grid">' + emptyCells + dayCells + '</div>' +
    '<div data-role="cal-detail" class="meta-text" style="display:flex; flex-direction:column; gap:6px;">Ketuk tanggal bertitik untuk melihat detail jadwal.</div>';

  container.appendChild(card);

  const detailEl = card.querySelector('[data-role="cal-detail"]');
  for (const btn of card.querySelectorAll('[data-cal-ymd]')) {
    btn.addEventListener('click', () => {
      const ymd = btn.dataset.calYmd;
      const bList = billsByDate.get(ymd) || [];
      const mList = maintByDate.get(ymd) || [];

      if (bList.length === 0 && mList.length === 0) {
        detailEl.innerHTML = '<span><strong>' + ymd + '</strong> — Tidak ada jadwal jatuh tempo.</span>';
        return;
      }

      const itemsHtml =
        bList
          .map(
            (b) =>
              '<div style="display:flex; justify-content:space-between;"><span><span style="color:var(--expense-text);display:inline-flex;vertical-align:middle;margin-right:4px;">' +
              uiIcon('bill', 14) +
              '</span>' +
              escapeHtml(b.nama_tagihan) +
              '</span><strong class="tabular-nums amount-expense">' +
              formatRupiah(b.nominal) +
              '</strong></div>'
          )
          .join('') +
        mList
          .map(
            (m) =>
              '<div style="display:flex; justify-content:space-between;"><span><span style="color:var(--brand-amber);display:inline-flex;vertical-align:middle;margin-right:4px;">' +
              uiIcon('wrench', 14) +
              '</span>' +
              escapeHtml(m.judul) +
              (m.is_completed ? ' (Selesai)' : '') +
              '</span><strong class="tabular-nums">' +
              formatRupiah(m.estimasi_biaya) +
              '</strong></div>'
          )
          .join('');

      detailEl.innerHTML = '<strong>' + ymd + '</strong>' + itemsHtml;
    });
  }
}