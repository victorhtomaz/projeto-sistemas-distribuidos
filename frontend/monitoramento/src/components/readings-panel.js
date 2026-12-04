import { createAlertBanner } from './alert-banner.js';
import { createReadingsChartGrid } from './readings-chart.js';
import { createReadingsSummaryCards } from './readings-summary-cards.js';
import { createReadingsTable } from './readings-table.js';
import { createChartsSkeleton, createSummaryCardsSkeleton } from './skeleton.js';

/**
 * Painel de leituras de um período (espelha a interface de createPhotosPanel).
 * A página define o período e chama setLoading / setReadings / setError / dispose.
 */
export function createReadingsPanel({ onRetry = null, onExpandPeriod = null } = {}) {
  const section = document.createElement('section');
  section.dataset.js = 'readings-panel';
  section.className = 'space-y-4';

  const header = document.createElement('div');
  header.className = 'flex items-baseline justify-between gap-3';

  const title = document.createElement('h2');
  title.className = 'text-lg font-semibold text-ink dark:text-white';
  title.textContent = 'Leituras do período';

  const count = document.createElement('p');
  count.dataset.js = 'readings-panel-count';
  count.className = 'text-sm tabular-nums text-ink-muted dark:text-slate-400';

  header.append(title, count);

  const stateSlot = document.createElement('div');
  stateSlot.className = 'empty:hidden';

  const content = document.createElement('div');
  content.className = 'space-y-6 empty:hidden';

  const summaryCards = createReadingsSummaryCards();
  const chartGrid = createReadingsChartGrid();
  const readingsTable = createReadingsTable();

  section.append(header, stateSlot, content);

  function clearContent() {
    chartGrid.dispose();
    content.replaceChildren();
  }

  function setLoading() {
    clearContent();
    count.textContent = '';
    const skeletonWrap = document.createElement('div');
    skeletonWrap.className = 'space-y-6';
    skeletonWrap.append(createSummaryCardsSkeleton(), createChartsSkeleton());
    stateSlot.replaceChildren(skeletonWrap);
  }

  function setError(error) {
    clearContent();
    count.textContent = '';
    stateSlot.replaceChildren(
      createAlertBanner({
        variant: 'error',
        title: error?.title || 'Falha ao carregar as leituras',
        detail: error?.detail || 'Não foi possível consultar os dados dos sensores.',
        action: onRetry ? { label: 'Tentar novamente', onClick: onRetry } : null,
      })
    );
  }

  function setReadings(items) {
    count.textContent = items.length === 1 ? '1 leitura' : `${items.length} leituras`;

    if (items.length === 0) {
      clearContent();
      const emptyBox = document.createElement('div');
      emptyBox.className =
        'space-y-3 rounded-2xl border border-dashed border-border-input p-8 text-center dark:border-border-input-dark';

      const emptyText = document.createElement('p');
      emptyText.className = 'text-sm text-ink-muted dark:text-slate-400';
      emptyText.textContent = 'Nenhuma leitura registrada neste período.';
      emptyBox.appendChild(emptyText);

      if (onExpandPeriod) {
        const expandBtn = document.createElement('button');
        expandBtn.type = 'button';
        expandBtn.dataset.js = 'readings-expand-period';
        expandBtn.className =
          'inline-flex h-9 items-center justify-center rounded-xl border border-border-input bg-surface px-3.5 text-xs font-medium text-ink transition hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:border-border-input-dark dark:bg-surface-dark dark:text-slate-200 dark:hover:bg-canvas-dark';
        expandBtn.textContent = 'Ampliar para 30 dias';
        expandBtn.addEventListener('click', onExpandPeriod);
        emptyBox.appendChild(expandBtn);
      }

      stateSlot.replaceChildren(emptyBox);
      return;
    }

    stateSlot.replaceChildren();
    summaryCards.update(items);
    chartGrid.update(items);
    readingsTable.update(items);
    content.replaceChildren(summaryCards.element, chartGrid.element, readingsTable.element);
  }

  function dispose() {
    clearContent();
    stateSlot.replaceChildren();
  }

  return { element: section, setLoading, setError, setReadings, dispose };
}
