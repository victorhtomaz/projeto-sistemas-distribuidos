import { computeMetricStats, METRIC_DEFINITIONS } from '../utils/reading-format.js';

export function createReadingsSummaryCards() {
  const section = document.createElement('section');
  section.dataset.js = 'readings-summary';
  section.setAttribute('aria-label', 'Resumo das medições');
  section.className = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4';

  function update(readings) {
    const fragment = document.createDocumentFragment();

    for (const metric of METRIC_DEFINITIONS) {
      const stats = computeMetricStats(readings, metric.key);

      const card = document.createElement('article');
      card.dataset.js = `summary-card-${metric.key}`;
      card.className =
        'space-y-2 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

      const label = document.createElement('p');
      label.className = 'text-xs font-medium uppercase tracking-wide text-ink-muted dark:text-slate-400';
      label.textContent = metric.label;

      const latestValue = document.createElement('p');
      latestValue.className = 'text-2xl font-semibold text-ink dark:text-white';
      latestValue.textContent = metric.format(stats.latest);

      const details = document.createElement('p');
      details.className = 'text-xs text-ink-muted dark:text-slate-400';
      details.textContent =
        stats.count > 0
          ? `Mín ${metric.format(stats.min)} · Méd ${metric.format(stats.average)} · Máx ${metric.format(stats.max)}`
          : 'Sem medições no período';

      card.append(label, latestValue, details);
      fragment.appendChild(card);
    }

    section.replaceChildren(fragment);
  }

  return { element: section, update };
}
