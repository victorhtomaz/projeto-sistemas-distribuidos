import {
  formatMetricValue,
  formatReadingTimestamp,
  sortReadingsByTimestamp,
} from '../utils/reading-format.js';

const PAGE_SIZE = 50;

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadReadingsCsv(readings, includeDevice) {
  const headers = ['data_hora'];
  if (includeDevice) headers.push('sensor');
  headers.push('temperatura_c', 'umidade_pct', 'pressao_hpa', 'sinal_dbm');

  const lines = [headers.join(',')];
  for (const item of readings) {
    const pressureHpa =
      typeof item.pressure === 'number' && !Number.isNaN(item.pressure)
        ? (item.pressure / 100).toFixed(1)
        : '';
    const row = [item.timestamp || ''];
    if (includeDevice) row.push(item.device || '');
    row.push(item.temperature ?? '', item.humidity ?? '', pressureHpa, item.rssi ?? '');
    lines.push(row.map(escapeCsvCell).join(','));
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `leituras-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createReadingsTable() {
  const section = document.createElement('section');
  section.dataset.js = 'readings-table-section';
  section.className =
    'overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

  const header = document.createElement('div');
  header.className =
    'flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-4 dark:border-border-subtle-dark';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'flex items-baseline gap-2.5';

  const title = document.createElement('h3');
  title.className = 'text-base font-semibold text-ink dark:text-white';
  title.textContent = 'Histórico de leituras';

  const counter = document.createElement('span');
  counter.dataset.js = 'readings-count';
  counter.className = 'text-xs tabular-nums text-ink-muted dark:text-slate-400';

  titleGroup.append(title, counter);

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.dataset.js = 'readings-export-csv';
  exportBtn.className =
    'inline-flex h-8 items-center justify-center rounded-xl border border-border-input px-3 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  exportBtn.textContent = 'Exportar CSV';

  header.append(titleGroup, exportBtn);

  const mobileHint = document.createElement('p');
  mobileHint.className =
    'border-b border-border-subtle bg-canvas/60 px-4 py-1.5 text-[11px] text-ink-muted sm:hidden dark:border-border-subtle-dark dark:bg-canvas-dark/60 dark:text-slate-400';
  mobileHint.textContent = 'Deslize horizontalmente para ver todas as colunas →';

  const tableWrap = document.createElement('div');
  tableWrap.className = 'overflow-x-auto';

  const table = document.createElement('table');
  table.className = 'w-full border-collapse text-left text-sm';

  const thead = document.createElement('thead');
  thead.className =
    'bg-canvas text-xs font-semibold uppercase tracking-wide text-ink-muted dark:bg-canvas-dark dark:text-slate-400';

  const tbody = document.createElement('tbody');
  tbody.className = 'divide-y divide-border-subtle dark:divide-border-subtle-dark';

  table.append(thead, tbody);
  tableWrap.appendChild(table);

  const footer = document.createElement('div');
  footer.className =
    'hidden border-t border-border-subtle px-5 py-3 text-center dark:border-border-subtle-dark';

  const loadMoreBtn = document.createElement('button');
  loadMoreBtn.type = 'button';
  loadMoreBtn.dataset.js = 'readings-load-more';
  loadMoreBtn.className =
    'inline-flex h-9 items-center justify-center rounded-xl border border-border-input px-4 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
  loadMoreBtn.textContent = 'Carregar mais leituras';

  footer.appendChild(loadMoreBtn);
  section.append(header, mobileHint, tableWrap, footer);

  let baseSortedAsc = [];
  let orderedReadings = [];
  let sortDesc = true;
  let visibleCount = 0;
  let hasDeviceColumn = false;

  function updateCounter() {
    const total = orderedReadings.length;
    if (visibleCount < total) {
      counter.textContent = `Exibindo ${visibleCount} de ${total}`;
      return;
    }
    counter.textContent = total === 1 ? '1 leitura' : `${total} leituras`;
  }

  function renderHeaders() {
    const row = document.createElement('tr');

    const dateTh = document.createElement('th');
    dateTh.scope = 'col';
    dateTh.setAttribute('aria-sort', sortDesc ? 'descending' : 'ascending');
    dateTh.className = 'whitespace-nowrap px-4 py-3';

    const sortBtn = document.createElement('button');
    sortBtn.type = 'button';
    sortBtn.dataset.js = 'readings-sort-date';
    sortBtn.className =
      'inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-ink-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-400 dark:hover:text-white';
    sortBtn.textContent = `Data e hora ${sortDesc ? '↓' : '↑'}`;
    sortBtn.addEventListener('click', () => {
      sortDesc = !sortDesc;
      renderRowsFromStart();
    });
    dateTh.appendChild(sortBtn);
    row.appendChild(dateTh);

    if (hasDeviceColumn) {
      const devTh = document.createElement('th');
      devTh.scope = 'col';
      devTh.className = 'whitespace-nowrap px-4 py-3';
      devTh.textContent = 'Sensor';
      row.appendChild(devTh);
    }

    for (const labelText of ['Temperatura', 'Umidade', 'Pressão', 'Sinal']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.className = 'whitespace-nowrap px-4 py-3 text-right';
      th.textContent = labelText;
      row.appendChild(th);
    }
    thead.replaceChildren(row);
  }

  function appendRows(startIndex, endIndex) {
    const fragment = document.createDocumentFragment();
    for (let index = startIndex; index < endIndex; index += 1) {
      const reading = orderedReadings[index];
      const tr = document.createElement('tr');
      tr.className = 'text-ink hover:bg-canvas/60 dark:text-slate-200 dark:hover:bg-canvas-dark/60';

      const cells = [{ text: formatReadingTimestamp(reading.timestamp), alignRight: false }];
      if (hasDeviceColumn) cells.push({ text: reading.device || '—', alignRight: false });
      cells.push(
        { text: formatMetricValue('temperature', reading.temperature), alignRight: true },
        { text: formatMetricValue('humidity', reading.humidity), alignRight: true },
        { text: formatMetricValue('pressure', reading.pressure), alignRight: true },
        { text: formatMetricValue('rssi', reading.rssi), alignRight: true }
      );

      for (const cell of cells) {
        const td = document.createElement('td');
        td.className = cell.alignRight
          ? 'whitespace-nowrap px-4 py-3 text-right tabular-nums'
          : 'whitespace-nowrap px-4 py-3 tabular-nums';
        td.textContent = cell.text;
        tr.appendChild(td);
      }

      fragment.appendChild(tr);
    }
    tbody.appendChild(fragment);
  }

  function updateFooter() {
    const remaining = orderedReadings.length - visibleCount;
    if (remaining > 0) {
      footer.classList.remove('hidden');
      loadMoreBtn.textContent = `Carregar mais (${remaining} restantes)`;
    } else {
      footer.classList.add('hidden');
    }
    updateCounter();
  }

  function renderRowsFromStart() {
    orderedReadings = sortDesc ? [...baseSortedAsc].reverse() : [...baseSortedAsc];
    renderHeaders();
    tbody.replaceChildren();
    visibleCount = Math.min(orderedReadings.length, PAGE_SIZE);
    appendRows(0, visibleCount);
    updateFooter();
  }

  loadMoreBtn.addEventListener('click', () => {
    const nextCount = Math.min(orderedReadings.length, visibleCount + PAGE_SIZE);
    appendRows(visibleCount, nextCount);
    visibleCount = nextCount;
    updateFooter();
  });

  exportBtn.addEventListener('click', () => {
    if (orderedReadings.length > 0) {
      downloadReadingsCsv(orderedReadings, hasDeviceColumn);
    }
  });

  function update(readings) {
    baseSortedAsc = sortReadingsByTimestamp(readings);
    hasDeviceColumn = baseSortedAsc.some((item) => Boolean(item.device));
    exportBtn.disabled = baseSortedAsc.length === 0;
    renderRowsFromStart();
  }

  return { element: section, update };
}
