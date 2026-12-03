import { ApiError } from '../utils/errors.js';
import { authFetch } from './auth-api.js';

const PHOTOS_ENDPOINT = '/api/photos';

const STATUS_TITLES = {
  400: 'Requisição inválida',
  401: 'Sessão expirada',
  403: 'Acesso negado',
  404: 'Não encontrado',
  413: 'Arquivo grande demais',
  415: 'Formato não suportado',
  422: 'Dados inválidos',
  500: 'Erro interno do serviço',
  502: 'Serviço indisponível',
  503: 'Serviço indisponível',
  504: 'Tempo de resposta esgotado',
};

/** Cache das imagens já baixadas (id da foto -> Promise<object URL>). */
const imageCache = new Map();

/**
 * O serviço de visão (FastAPI) responde erros como { "detail": "mensagem" }
 * ou { "detail": [{ "msg": "..." }] } (422).
 */
async function toApiError(response) {
  let detail = '';
  try {
    const payload = await response.json();
    const raw = payload?.detail;
    detail = Array.isArray(raw) ? raw.map((item) => item?.msg || String(item)).join('; ') : String(raw ?? '');
  } catch {
    // Corpo não é JSON (ex.: página de erro do Nginx).
  }

  return new ApiError({
    status: response.status,
    title: STATUS_TITLES[response.status] || `Erro HTTP ${response.status}`,
    detail: detail || 'O serviço de fotos não respondeu como esperado. Tente novamente em instantes.',
  });
}

/** Lista as fotos cuja captura está entre `from` e `to` (objetos Date). */
export async function listPhotos({ from, to }) {
  const params = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  const response = await authFetch(`${PHOTOS_ENDPOINT}?${params}`, { method: 'GET' });

  if (!response.ok) {
    throw await toApiError(response);
  }
  return response.json();
}

/** Envia um JPEG (somente administradores). Devolve a foto já analisada. */
export async function uploadPhoto(file) {
  const body = new FormData();
  body.append('file', file, file.name);

  const response = await authFetch(PHOTOS_ENDPOINT, { method: 'POST', body });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return response.json();
}

/**
 * O <img> não envia o cabeçalho Authorization, então a imagem é baixada com
 * authFetch e exibida por meio de um object URL.
 */
export function getPhotoImageUrl(photo) {
  if (!imageCache.has(photo.id)) {
    const request = (async () => {
      const response = await authFetch(photo.image_url, { method: 'GET' });
      if (!response.ok) {
        throw await toApiError(response);
      }
      return URL.createObjectURL(await response.blob());
    })();

    request.catch(() => imageCache.delete(photo.id));
    imageCache.set(photo.id, request);
  }
  return imageCache.get(photo.id);
}

/** Libera a memória dos object URLs (chamar ao sair da página). */
export function clearPhotoImageCache() {
  for (const request of imageCache.values()) {
    request.then((url) => URL.revokeObjectURL(url)).catch(() => {});
  }
  imageCache.clear();
}
