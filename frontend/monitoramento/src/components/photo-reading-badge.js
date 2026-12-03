import { formatTimeDelta } from '../utils/photo-reading-match.js';
import {
  formatMetricValue,
  formatReadingTimestamp,
  METRIC_DEFINITIONS,
} from '../utils/reading-format.js';

function hasReadingContext(photo) {
  return photo?.readingsUnavailable === true || photo?.nearestReading !== undefined;
}

/**
 * Faixa compacta para o card da foto no Dashboard:
 * temperatura, umidade e diferença de tempo (ou mensagem discreta de ausência).
 */
export function createPhotoReadingCompact(photo) {
  if (!hasReadingContext(photo)) {
    return null;
  }

  const wrap = document.createElement('div');
  wrap.dataset.js = 'photo-nearest-reading';

  if (photo.readingsUnavailable) {
    wrap.className = 'text-xs text-ink-muted dark:text-slate-400';
    wrap.textContent = 'Leitura do sensor indisponível';
    return wrap;
  }

  if (!photo.nearestReading) {
    wrap.className = 'text-xs text-ink-muted dark:text-slate-400';
    wrap.textContent = 'Sem leitura próxima (±10 min)';
    return wrap;
  }

  const { reading, diffMs } = photo.nearestReading;
  const temp = formatMetricValue('temperature', reading.temperature);
  const humidity = formatMetricValue('humidity', reading.humidity);
  const delta = formatTimeDelta(diffMs);

  wrap.className =
    'flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-border-subtle bg-canvas px-2.5 py-1.5 text-xs text-ink dark:border-border-subtle-dark dark:bg-canvas-dark dark:text-slate-200';

  const metricsText = document.createElement('span');
  metricsText.className = 'font-medium';
  metricsText.textContent = `${temp} · ${humidity}`;

  const deltaBadge = document.createElement('span');
  deltaBadge.className = 'text-ink-muted dark:text-slate-400';
  deltaBadge.textContent = `· ${delta}`;

  wrap.append(metricsText, deltaBadge);
  return wrap;
}

/**
 * Bloco completo para o modal ampliado da foto no Dashboard:
 * todas as 4 métricas, horário exato, diferença e identificador do sensor.
 */
export function createPhotoReadingDetails(photo) {
  if (!hasReadingContext(photo)) {
    return null;
  }

  const section = document.createElement('section');
  section.dataset.js = 'photo-dialog-nearest-reading';
  section.className =
    'space-y-2.5 rounded-xl border border-border-subtle bg-canvas p-4 dark:border-border-subtle-dark dark:bg-canvas-dark';

  const header = document.createElement('div');
  header.className = 'flex flex-wrap items-baseline justify-between gap-2';

  const heading = document.createElement('h3');
  heading.className = 'text-xs font-semibold uppercase tracking-wide text-ink-muted dark:text-slate-400';
  heading.textContent = 'Leitura mais próxima';

  header.appendChild(heading);

  if (photo.readingsUnavailable) {
    const notice = document.createElement('p');
    notice.className = 'text-xs text-ink-muted dark:text-slate-400';
    notice.textContent = 'Não foi possível consultar a leitura do sensor para esta foto.';
    section.append(header, notice);
    return section;
  }

  if (!photo.nearestReading) {
    const empty = document.createElement('p');
    empty.className = 'text-xs text-ink-muted dark:text-slate-400';
    empty.textContent = 'Nenhuma leitura encontrada dentro de ±10 min do horário da captura.';
    section.append(header, empty);
    return section;
  }

  const { reading, diffMs } = photo.nearestReading;

  const metaParts = [formatReadingTimestamp(reading.timestamp), formatTimeDelta(diffMs)];
  if (reading.device) {
    metaParts.push(reading.device);
  }

  const meta = document.createElement('p');
  meta.className = 'text-xs text-ink-muted dark:text-slate-400';
  meta.textContent = metaParts.join(' · ');
  header.appendChild(meta);

  const grid = document.createElement('dl');
  grid.className = 'grid grid-cols-2 gap-3 sm:grid-cols-4';

  const fragment = document.createDocumentFragment();
  for (const metric of METRIC_DEFINITIONS) {
    const cell = document.createElement('div');
    cell.className =
      'rounded-lg border border-border-subtle bg-surface px-3 py-2 dark:border-border-subtle-dark dark:bg-surface-dark';

    const dt = document.createElement('dt');
    dt.className = 'text-xs text-ink-muted dark:text-slate-400';
    dt.textContent = metric.label;

    const dd = document.createElement('dd');
    dd.className = 'mt-0.5 text-sm font-semibold text-ink dark:text-white';
    dd.textContent = metric.format(reading[metric.key]);

    cell.append(dt, dd);
    fragment.appendChild(cell);
  }

  grid.appendChild(fragment);
  section.append(header, grid);
  return section;
}
