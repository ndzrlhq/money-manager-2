import { calculateMonthlyHeatmap } from '../../domain/heatmapCalculator.js';
import { formatRupiah } from '../../domain/balanceCalculator.js';
import { toLocalYmd, isDateInClosedPeriod } from '../../domain/budgetEngine.js';
import { uiIcon } from './icons.js';

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

/**
 * Merender kartu Spending Heatmap 7 kolom ke container target.
 * Dilengkapi toggle "Sertakan Tagihan" dan aksi ketuk tanggal.
 */
export function renderSpendingHeatmapCard(
  container,
  {
    year = new Date().getFullYear(),
    monthIndex = new Date().getMonth(),
    transactions = [],
    periods = [],
    includeBills = false,
    onToggleIncludeBills,
    onQuickAddDate,
  } = {}
) {
  const data = calculateMonthlyHeatmap({ year, monthIndex, transactions, includeBills });
  const todayYmd = toLocalYmd(new Date());
  const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });

  const emptyCells = Array.from({ length: data.leadingEmptyCells })
    .map(() => '<div class="heatmap-cell is-empty"></div>')
    .join('');

  const dayCells = data.days
    .map((d) => {
      const cls =
        'heatmap-cell tabular-nums' +
        (d.level > 0 ? ' level-' + d.level : '') +
        (d.ymd === todayYmd ? ' is-today' : '');
      return (
        '<button type="button" class="' +
        cls +
        '" data-hm-ymd="' +
        d.ymd +
        '" data-hm-amt="' +
        d.amount +
        '" title="' +
        d.ymd +
        ': ' +
        formatRupiah(d.amount) +
        '">' +
        d.day +
        '</button>'
      );
    })
    .join('');

  const card = document.createElement('section');
  card.className = 'neo-card';
  card.style.display = 'flex';
  card.style.flexDirection = 'column';
  card.style.gap = '10px';
  card.innerHTML =
    '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
    '<div>' +
    '<div style="font-size:0.9375rem; font-weight:600;">Spending Heatmap</div>' +
    '<div class="meta-text tabular-nums">' + monthLabel + ' • Rata-rata ' + formatRupiah(data.dailyAverage) + '/hari</div>' +
    '</div>' +
    '<label style="display:flex; align-items:center; gap:6px; font-size:0.75rem; color:var(--text-secondary); cursor:pointer;">' +
    '<input type="checkbox" data-role="hm-bills" ' + (includeBills ? 'checked' : '') + ' style="width:16px; height:16px;" />' +
    '<span>+Tagihan</span>' +
    '</label>' +
    '</div>' +
    '<div class="heatmap-weekdays">' +
    WEEKDAYS.map((w) => '<span>' + w + '</span>').join('') +
    '</div>' +
    '<div class="heatmap-grid">' + emptyCells + dayCells + '</div>' +
    '<div class="meta-text" data-role="hm-detail" style="min-height:18px;">Ketuk tanggal untuk melihat total belanja harian.</div>';

  container.appendChild(card);

  card.querySelector('[data-role="hm-bills"]')?.addEventListener('change', (e) => {
    if (onToggleIncludeBills) onToggleIncludeBills(e.target.checked);
  });

  const detailEl = card.querySelector('[data-role="hm-detail"]');
  for (const cell of card.querySelectorAll('[data-hm-ymd]')) {
    cell.addEventListener('click', () => {
      const ymd = cell.dataset.hmYmd;
      const amt = Number(cell.dataset.hmAmt || 0);
      const closed = isDateInClosedPeriod(ymd, periods);
      detailEl.innerHTML =
        '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
        '<span class="tabular-nums"><strong>' + ymd + '</strong>: ' + formatRupiah(amt) + '</span>' +
        (closed
          ? '<span style="display:inline-flex;align-items:center;gap:4px;">Tutup Buku ' + uiIcon('lock', 13) + '</span>'
          : '<button type="button" class="neo-chip active" data-role="hm-add" data-ymd="' + ymd + '">+ Catat</button>') +
        '</div>';

      detailEl.querySelector('[data-role="hm-add"]')?.addEventListener('click', () => {
        if (onQuickAddDate) onQuickAddDate(ymd);
      });
    });
  }
}