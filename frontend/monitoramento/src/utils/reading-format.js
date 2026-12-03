const DATETIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

const SHORT_TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

const NUMBER_1_DEC = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const NUMBER_0_DEC = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
});

export const METRIC_DEFINITIONS = Object.freeze([
  {
    key: 'temperature',
    label: 'Temperatura',
    unit: '°C',
    stroke: '#0f766e',
    fill: 'rgba(20, 184, 166, 0.14)',
    format: (value) => (value == null ? '—' : `${NUMBER_1_DEC.format(value)} °C`),
  },
  {
    key: 'humidity',
    label: 'Umidade',
    unit: '%',
    stroke: '#0284c7',
    fill: 'rgba(14, 165, 233, 0.14)',
    format: (value) => (value == null ? '—' : `${NUMBER_1_DEC.format(value)} %`),
  },
  {
    key: 'pressure',
    label: 'Pressão',
    unit: 'hPa',
    stroke: '#059669',
    fill: 'rgba(16, 185, 129, 0.14)',
    format: (value) => (value == null ? '—' : `${NUMBER_1_DEC.format(value / 100)} hPa`),
  },
  {
    key: 'rssi',
    label: 'Sinal',
    unit: 'dBm',
    stroke: '#e11d48',
    fill: 'rgba(244, 63, 94, 0.12)',
    format: (value) => (value == null ? '—' : `${NUMBER_0_DEC.format(value)} dBm`),
  },
]);

export function formatReadingTimestamp(isoString) {
  const date = new Date(isoString);
  return Number.isNaN(date.getTime()) ? isoString : DATETIME_FORMATTER.format(date);
}

export function formatShortTimestamp(isoString) {
  const date = new Date(isoString);
  return Number.isNaN(date.getTime()) ? isoString : SHORT_TIME_FORMATTER.format(date);
}

export function formatMetricValue(metricKey, value) {
  const metric = METRIC_DEFINITIONS.find((item) => item.key === metricKey);
  return metric ? metric.format(value) : String(value ?? '—');
}

export function computeMetricStats(readings, metricKey) {
  let latest = null;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;

  for (const reading of readings) {
    const value = reading[metricKey];
    if (typeof value !== 'number' || Number.isNaN(value)) {
      continue;
    }
    latest = value;
    if (value < min) min = value;
    if (value > max) max = value;
    sum += value;
    count += 1;
  }

  if (count === 0) {
    return { latest: null, average: null, min: null, max: null, count: 0 };
  }

  return {
    latest,
    average: sum / count,
    min,
    max,
    count,
  };
}
