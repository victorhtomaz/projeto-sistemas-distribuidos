import { formatMetricValue, formatReadingTimestamp } from '../utils/reading-format.js';

const PAGE_SIZE = 50;

export function createReadingsTable() {
  const section = document.createElement('section');
  section.dataset.js = 'readings-table-section';
  section.className =
    'overflow-hidden rounded-2xl border border-border-subtle bg-surface shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

  const header = document.createElement('div');
  header.className =
    'flex items-center justify-between border-b border-border-subtle px-5 py-4 dark:border-border-subtle-dark';

  const title = document.createElement('h2');
  title.className = 'text-base font-semibold text-ink dark:text-white';
  title.textContent = 'Histórico de leituras';

  const counter = document.createElement('span');
  counter.dataset.js = 'readings-count';
  counter.className = 'text-xs text-ink-muted dark:text-slate-400';

  header.append(title, counter);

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
  section.append(header, tableWrap, footer);

  let orderedReadings = [];
  let visibleCount = 0;
  let hasDeviceColumn = false;

  function renderHeaders() {
    const row = document.createElement('tr');
    const labels = ['Data e hora'];
    if (hasDeviceColumn) labels.push('Sensor');
    labels.push('Temperatura', 'Umidade', 'Pressão', 'Sinal');

    for (const labelText of labels) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.className = 'whitespace-nowrap px-4 py-3';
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

      const values = [formatReadingTimestamp(reading.timestamp)];
      if (hasDeviceColumn) values.push(reading.device || '—');
      values.push(
        formatMetricValue('temperature', reading.temperature),
        formatMetricValue('humidity', reading.humidity),
        formatMetricValue('pressure', reading.pressure),
        formatMetricValue('rssi', reading.rssi)
      );

      for (const cellText of values) {
        const td = document.createElement('td');
        td.className = 'whitespace-nowrap px-4 py-3';
        td.textContent = cellText;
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
  }

  loadMoreBtn.addEventListener('click', () => {
    const nextCount = Math.min(orderedReadings.length, visibleCount + PAGE_SIZE);
    appendRows(visibleCount, nextCount);
    visibleCount = nextCount;
    updateFooter();
  });

  function update(readings) {
    orderedReadings = [...readings].reverse();
    hasDeviceColumn = orderedReadings.some((item) => Boolean(item.device));
    counter.textContent =
      orderedReadings.length === 1 ? '1 leitura' : `${orderedReadings.length} leituras`;

    renderHeaders();
    tbody.replaceChildren();
    visibleCount = Math.min(orderedReadings.length, PAGE_SIZE);
    appendRows(0, visibleCount);
    updateFooter();
  }

  return { element: section, update };
}
