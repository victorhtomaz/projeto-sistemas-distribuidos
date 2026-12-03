export const NEAREST_READING_MAX_DIFF_MS = 10 * 60 * 1000;

function toValidTimestampMs(value) {
  if (typeof value !== 'string' || !value) {
    return null;
  }
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Expande o período nas bordas para permitir que fotos capturadas próximas
 * ao início ou fim encontrem leituras adjacentes dentro da tolerância.
 */
export function expandRangeForMatching({ from, to }, marginMs = NEAREST_READING_MAX_DIFF_MS) {
  return {
    from: new Date(from.getTime() - marginMs),
    to: new Date(to.getTime() + marginMs),
  };
}

/** Filtra apenas leituras cujo timestamp está dentro do período [from, to] (inclusivo). */
export function filterReadingsInRange(readings, { from, to }) {
  if (!Array.isArray(readings) || readings.length === 0) {
    return [];
  }

  const fromMs = from.getTime();
  const toMs = to.getTime();

  return readings.filter((reading) => {
    const ms = toValidTimestampMs(reading?.timestamp);
    return ms !== null && ms >= fromMs && ms <= toMs;
  });
}

function indexSortedReadings(readings) {
  if (!Array.isArray(readings) || readings.length === 0) {
    return [];
  }

  const indexed = [];
  let isSorted = true;
  let prevMs = -Infinity;

  for (const reading of readings) {
    const ms = toValidTimestampMs(reading?.timestamp);
    if (ms === null) {
      continue;
    }
    if (ms < prevMs) {
      isSorted = false;
    }
    prevMs = ms;
    indexed.push({ ms, reading });
  }

  if (!isSorted) {
    indexed.sort((a, b) => a.ms - b.ms);
  }

  return indexed;
}

function findNearestIndexedReading(indexedReadings, targetMs, maxDiffMs) {
  if (indexedReadings.length === 0 || targetMs === null) {
    return null;
  }

  let low = 0;
  let high = indexedReadings.length;

  while (low < high) {
    const mid = (low + high) >>> 1;
    if (indexedReadings[mid].ms < targetMs) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  let best = null;
  let bestDiffMs = Infinity;

  // Avalia primeiro o vizinho anterior e depois o posterior: em empate exato, prefere o anterior.
  for (const candidateIndex of [low - 1, low]) {
    if (candidateIndex < 0 || candidateIndex >= indexedReadings.length) {
      continue;
    }
    const candidate = indexedReadings[candidateIndex];
    const diffMs = Math.abs(candidate.ms - targetMs);
    if (diffMs < bestDiffMs) {
      bestDiffMs = diffMs;
      best = {
        reading: candidate.reading,
        diffMs,
        signedDiffMs: candidate.ms - targetMs,
      };
    }
  }

  if (!best || best.diffMs > maxDiffMs) {
    return null;
  }

  return best;
}

/**
 * Associa a cada foto a leitura de sensor mais próxima dentro de `maxDiffMs`.
 * Não muta os objetos originais.
 */
export function attachNearestReadings(
  photos,
  readings,
  { maxDiffMs = NEAREST_READING_MAX_DIFF_MS, readingsUnavailable = false } = {}
) {
  if (!Array.isArray(photos) || photos.length === 0) {
    return [];
  }

  if (readingsUnavailable) {
    return photos.map((photo) => ({
      ...photo,
      nearestReading: null,
      readingsUnavailable: true,
    }));
  }

  const indexedReadings = indexSortedReadings(readings);

  return photos.map((photo) => {
    const capturedMs = toValidTimestampMs(photo?.captured_at);
    const nearestReading = findNearestIndexedReading(indexedReadings, capturedMs, maxDiffMs);
    return {
      ...photo,
      nearestReading,
      readingsUnavailable: false,
    };
  });
}

/** Formata a diferença absoluta de tempo entre a foto e a leitura para exibição na UI. */
export function formatTimeDelta(diffMs) {
  if (typeof diffMs !== 'number' || Number.isNaN(diffMs) || diffMs < 0) {
    return '—';
  }
  if (diffMs < 1000) {
    return 'no instante';
  }
  if (diffMs < 60 * 1000) {
    return '< 1 min';
  }
  const minutes = Math.round(diffMs / (60 * 1000));
  return `±${minutes} min`;
}
