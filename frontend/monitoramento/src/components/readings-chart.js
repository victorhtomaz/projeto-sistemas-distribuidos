import {
  CategoryScale,
  Chart,
  Filler,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import {
  formatReadingTimestamp,
  formatShortTimestamp,
  METRIC_DEFINITIONS,
  sortReadingsByTimestamp,
} from '../utils/reading-format.js';
import { isDarkTheme, subscribeTheme } from '../utils/theme.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip
);

function getThemeColors() {
  const isDark = isDarkTheme();
  return {
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
    tick: isDark ? '#94a3b8' : '#52635e',
  };
}

function formatAxisTick(metric, value) {
  if (metric.key === 'rssi') return `${Math.round(value)} ${metric.unit}`;
  if (metric.key === 'pressure') return `${Math.round(value)}`;
  return `${value} ${metric.unit}`;
}

function createMetricChartCard(metric, sortedReadings, instances) {
  const points = sortedReadings.filter(
    (item) => typeof item[metric.key] === 'number' && !Number.isNaN(item[metric.key])
  );

  const card = document.createElement('article');
  card.dataset.js = `chart-card-${metric.key}`;
  card.className =
    'space-y-3 rounded-2xl border border-border-subtle bg-surface p-5 shadow-xs dark:border-border-subtle-dark dark:bg-surface-dark';

  const header = document.createElement('div');
  header.className = 'flex items-baseline justify-between gap-2';

  const title = document.createElement('h3');
  title.className = 'text-sm font-semibold text-ink dark:text-white';
  title.textContent = metric.key === 'pressure' ? `${metric.label} (${metric.unit})` : metric.label;

  const latestLabel = document.createElement('span');
  latestLabel.className = 'text-xs tabular-nums text-ink-muted dark:text-slate-400';
  latestLabel.textContent =
    points.length > 0
      ? `Última: ${metric.format(points[points.length - 1][metric.key])}`
      : 'Sem dados';

  header.append(title, latestLabel);
  card.appendChild(header);

  if (points.length === 0) {
    const empty = document.createElement('p');
    empty.className =
      'rounded-xl border border-dashed border-border-input py-8 text-center text-xs text-ink-muted dark:border-border-input-dark dark:text-slate-400';
    empty.textContent = 'Nenhuma medição disponível para este indicador.';
    card.appendChild(empty);
    return card;
  }

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'relative h-48 w-full';

  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute(
    'aria-label',
    `Gráfico de ${metric.label}. ${points.length} medições, última leitura ${metric.format(points[points.length - 1][metric.key])}.`
  );
  canvasWrap.appendChild(canvas);
  card.appendChild(canvasWrap);

  const theme = getThemeColors();
  const displayValues = points.map((item) =>
    metric.key === 'pressure' ? Number((item[metric.key] / 100).toFixed(1)) : item[metric.key]
  );
  const compactX = typeof window !== 'undefined' && window.innerWidth < 640;

  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels: points.map((item) => formatShortTimestamp(item.timestamp)),
      datasets: [
        {
          label: metric.label,
          data: displayValues,
          borderColor: metric.stroke,
          backgroundColor: metric.fill,
          borderWidth: 2,
          fill: 'start',
          tension: 0.25,
          pointRadius: points.length > 40 ? 0 : 2.5,
          pointHoverRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => {
              const idx = items[0]?.dataIndex ?? 0;
              return formatReadingTimestamp(points[idx].timestamp);
            },
            label: (ctx) => `${metric.label}: ${metric.format(points[ctx.dataIndex][metric.key])}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: theme.tick,
            maxTicksLimit: compactX ? 3 : 4,
            maxRotation: 0,
            autoSkip: true,
            autoSkipPadding: 14,
            font: { size: 11 },
          },
        },
        y: {
          grid: { color: theme.grid },
          ticks: {
            color: theme.tick,
            maxTicksLimit: 4,
            font: { size: 11 },
            callback: (val) => formatAxisTick(metric, Number(val)),
          },
        },
      },
    },
  });

  instances.push(chart);
  return card;
}

export function createReadingsChartGrid() {
  const instances = [];

  const section = document.createElement('section');
  section.dataset.js = 'readings-charts';
  section.setAttribute('aria-label', 'Gráficos das medições');
  section.className = 'grid grid-cols-1 gap-4 lg:grid-cols-2';

  const unsubscribeTheme = subscribeTheme(() => {
    const theme = getThemeColors();
    for (const chart of instances) {
      if (chart.options?.scales?.x?.ticks) chart.options.scales.x.ticks.color = theme.tick;
      if (chart.options?.scales?.y?.ticks) chart.options.scales.y.ticks.color = theme.tick;
      if (chart.options?.scales?.y?.grid) chart.options.scales.y.grid.color = theme.grid;
      chart.update('none');
    }
  });

  function destroyCharts() {
    while (instances.length > 0) {
      instances.pop().destroy();
    }
  }

  function update(readings) {
    destroyCharts();
    const sorted = sortReadingsByTimestamp(readings);
    const fragment = document.createDocumentFragment();
    for (const metric of METRIC_DEFINITIONS) {
      fragment.appendChild(createMetricChartCard(metric, sorted, instances));
    }
    section.replaceChildren(fragment);
  }

  function dispose() {
    unsubscribeTheme();
    destroyCharts();
    section.replaceChildren();
  }

  return { element: section, update, dispose };
}
