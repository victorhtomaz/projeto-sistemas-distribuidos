import { ValidationError } from './errors.js';

export const DEVICE_PATTERN = '^[a-zA-Z0-9._:-]{1,64}$';
export const WINDOW_PATTERN = '^[1-9]\\d{0,3}(s|m|h|d)$';

export const READINGS_QUERY_SCHEMA = Object.freeze({
  type: 'object',
  required: ['from', 'to'],
  additionalProperties: false,
  properties: {
    from: { type: 'string', format: 'iso-date-time' },
    to: { type: 'string', format: 'iso-date-time' },
    device: { type: 'string', pattern: DEVICE_PATTERN },
    window: { type: 'string', pattern: WINDOW_PATTERN },
  },
});

const FIELD_ERROR_MESSAGES = Object.freeze({
  from: "O parâmetro 'from' deve ser uma data/hora válida no formato ISO 8601.",
  to: "O parâmetro 'to' deve ser uma data/hora válida no formato ISO 8601.",
  device: "O parâmetro 'device' contém caracteres inválidos ou excede 64 caracteres.",
  window: "O parâmetro 'window' deve ser uma duração válida (ex.: '10m', '1h', '6h', '1d').",
});

export function formatQueryValidationError(validationErrors) {
  const firstError = Array.isArray(validationErrors) ? validationErrors[0] : null;
  if (!firstError) {
    return 'Parâmetros de consulta inválidos.';
  }

  if (firstError.keyword === 'required' && firstError.params?.missingProperty) {
    return `O parâmetro '${firstError.params.missingProperty}' é obrigatório.`;
  }

  if (firstError.keyword === 'additionalProperties' && firstError.params?.additionalProperty) {
    return `O parâmetro '${firstError.params.additionalProperty}' não é suportado.`;
  }

  const fieldName = firstError.instancePath?.replace(/^\//, '');
  if (fieldName && FIELD_ERROR_MESSAGES[fieldName]) {
    return FIELD_ERROR_MESSAGES[fieldName];
  }

  return 'Parâmetros de consulta inválidos.';
}

function parseIsoDate(isoValue, paramName) {
  const trimmed = String(isoValue ?? '').trim();
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed);
  const parsedDate = new Date(hasTimezone ? trimmed : `${trimmed}Z`);

  if (!trimmed || Number.isNaN(parsedDate.getTime())) {
    throw new ValidationError(`O parâmetro '${paramName}' não é uma data/hora válida.`);
  }

  return parsedDate;
}

export function normalizeReadingsQuery(query = {}) {
  const fromDate = parseIsoDate(query.from, 'from');
  const toDate = parseIsoDate(query.to, 'to');

  if (toDate.getTime() < fromDate.getTime()) {
    throw new ValidationError("O parâmetro 'to' deve ser maior ou igual a 'from'.");
  }

  return Object.freeze({
    fromDate,
    toDate,
    fromIso: fromDate.toISOString(),
    toIso: toDate.toISOString(),
    device: query.device ? query.device.trim() : null,
    window: query.window ? query.window.trim() : null,
  });
}
