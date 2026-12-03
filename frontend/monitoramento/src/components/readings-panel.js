import { createAlertBanner } from './alert-banner.js';
import { createReadingsChartGrid } from './readings-chart.js';
import { createReadingsSummaryCards } from './readings-summary-cards.js';
import { createReadingsTable } from './readings-table.js';

/**
 * Painel de leituras de um período (espelha a interface de createPhotosPanel).
 * A página define o período e chama setLoading / setReadings / setError / dispose.
 */
export function createReadingsPanel() {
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
  count.className = 'text-sm text-ink-muted dark:text-slate-400';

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
    const text = document.createElement('p');
    text.className = 'py-6 text-sm text-ink-muted dark:text-slate-400';
    text.textContent = 'Carregando leituras…';
    stateSlot.replaceChildren(text);
  }

  function setError(error) {
    clearContent();
    count.textContent = '';
    stateSlot.replaceChildren(
      createAlertBanner({
        variant: 'error',
        title: error?.title || 'Falha ao carregar as leituras',
        detail: error?.detail || 'Não foi possível consultar os dados dos sensores.',
      })
    );
  }

  function setReadings(items) {
    count.textContent = items.length === 1 ? '1 leitura' : `${items.length} leituras`;

    if (items.length === 0) {
      clearContent();
      const empty = document.createElement('p');
      empty.className =
        'rounded-2xl border border-dashed border-border-input p-8 text-center text-sm text-ink-muted dark:border-border-input-dark dark:text-slate-400';
      empty.textContent = 'Nenhuma leitura neste período.';
      stateSlot.replaceChildren(empty);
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
