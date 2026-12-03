import {
  computeMetricStats,
  formatShortTimestamp,
  METRIC_DEFINITIONS,
} from '../utils/reading-format.js';

function formatCompactStat(metric, value) {
  if (value == null) return '—';
  const full = metric.format(value);
  return full.replace(/\s*(°C|%|hPa|dBm)$/, '');
}

function createStatItem(labelText, valueText) {
  const item = document.createElement('div');
  item.className = 'min-w-0';

  const dt = document.createElement('dt');
  dt.className = 'text-[11px] text-ink-muted dark:text-slate-400';
  dt.textContent = labelText;

  const dd = document.createElement('dd');
  dd.className = 'whitespace-nowrap text-xs font-medium tabular-nums text-ink dark:text-slate-200';
  dd.textContent = valueText;

  item.append(dt, dd);
  return item;
}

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
        'flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

      const top = document.createElement('div');
      top.className = 'space-y-1';

      const labelRow = document.createElement('div');
      labelRow.className = 'flex items-baseline justify-between gap-2';

      const label = document.createElement('p');
      label.className = 'text-xs font-medium uppercase tracking-wide text-ink-muted dark:text-slate-400';
      label.textContent = metric.label;

      const latestTag = document.createElement('span');
      latestTag.className = 'text-[11px] text-ink-muted dark:text-slate-400';
      latestTag.textContent = stats.latestTimestamp
        ? formatShortTimestamp(stats.latestTimestamp)
        : 'Última';

      labelRow.append(label, latestTag);

      const latestValue = document.createElement('p');
      latestValue.className = 'text-2xl font-semibold tabular-nums text-ink dark:text-white';
      latestValue.textContent = metric.format(stats.latest);

      top.append(labelRow, latestValue);
      card.appendChild(top);

      if (stats.count > 0) {
        const statsGrid = document.createElement('dl');
        statsGrid.className =
          'grid grid-cols-3 gap-2 border-t border-border-subtle pt-2.5 dark:border-border-subtle-dark';
        statsGrid.append(
          createStatItem('Mín', formatCompactStat(metric, stats.min)),
          createStatItem('Méd', formatCompactStat(metric, stats.average)),
          createStatItem('Máx', formatCompactStat(metric, stats.max))
        );
        card.appendChild(statsGrid);
      } else {
        const empty = document.createElement('p');
        empty.className =
          'border-t border-border-subtle pt-2.5 text-xs text-ink-muted dark:border-border-subtle-dark dark:text-slate-400';
        empty.textContent = 'Sem medições no período';
        card.appendChild(empty);
      }

      fragment.appendChild(card);
    }

    section.replaceChildren(fragment);
  }

  return { element: section, update };
}
