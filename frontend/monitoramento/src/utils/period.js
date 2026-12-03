const PRESET_HOURS = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 };

function pad(value) {
  return String(value).padStart(2, '0');
}

/** Formata um Date (hora local) para o valor de <input type="datetime-local">. */
export function toDatetimeLocalValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Lê o valor de um <input type="datetime-local"> como hora local. */
export function fromDatetimeLocalValue(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Lê o limite superior de um <input type="datetime-local"> de forma inclusiva,
 * cobrindo todo o minuto selecionado (até 59s 999ms).
 */
export function fromDatetimeLocalEndValue(value) {
  const date = fromDatetimeLocalValue(value);
  if (!date) return null;
  date.setSeconds(59, 999);
  return date;
}

/** Período terminando agora: '24h', '7d' ou '30d'. */
export function rangeFromPreset(preset) {
  const hours = PRESET_HOURS[preset] ?? PRESET_HOURS['7d'];
  const to = new Date();
  return { from: new Date(to.getTime() - hours * 3600 * 1000), to };
}
