import { ApiError } from '../utils/errors.js';
import { authFetch } from './auth-api.js';

const READINGS_ENDPOINT = '/api/readings';

const STATUS_TITLES = {
  400: 'Requisição inválida',
  401: 'Sessão expirada',
  403: 'Acesso negado',
  500: 'Erro interno do serviço',
  502: 'Serviço indisponível',
  503: 'Serviço indisponível',
  504: 'Tempo de resposta esgotado',
};

async function toApiError(response) {
  let detail = '';
  try {
    const payload = await response.json();
    detail = typeof payload?.detail === 'string' ? payload.detail : '';
  } catch {
    // Non-JSON response (e.g., Nginx error page).
  }

  return new ApiError({
    status: response.status,
    title: STATUS_TITLES[response.status] || `Erro HTTP ${response.status}`,
    detail: detail || 'Não foi possível carregar as leituras dos sensores. Tente novamente em instantes.',
  });
}

export async function listReadings({ from, to, device = '', window = '' }) {
  const params = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });

  const normalizedDevice = device.trim();
  if (normalizedDevice) {
    params.set('device', normalizedDevice);
  }

  const normalizedWindow = window.trim();
  if (normalizedWindow) {
    params.set('window', normalizedWindow);
  }

  const response = await authFetch(`${READINGS_ENDPOINT}?${params}`, { method: 'GET' });
  if (!response.ok) {
    throw await toApiError(response);
  }

  return response.json();
}
