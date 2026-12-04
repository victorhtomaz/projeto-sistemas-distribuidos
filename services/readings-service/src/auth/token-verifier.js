import { jwtVerify } from 'jose';
import { UnauthorizedError } from '../domain/errors.js';

const ALLOWED_ALGORITHMS = ['RS256', 'ES256'];

function extractRoles(payload) {
  const rawRole = payload.role ?? payload.roles ?? [];
  if (typeof rawRole === 'string') {
    return [rawRole];
  }
  if (Array.isArray(rawRole)) {
    return rawRole.filter((entry) => typeof entry === 'string');
  }
  return [];
}

function toAuthenticatedUser(payload) {
  const id = typeof payload.sub === 'string' ? payload.sub : '';
  const email =
    (typeof payload.email === 'string' && payload.email) ||
    (typeof payload.name === 'string' && payload.name) ||
    id;

  return Object.freeze({
    id,
    email,
    roles: Object.freeze(extractRoles(payload)),
  });
}

export function createTokenVerifier({ jwksKeySet, issuer = null }) {
  const verifyOptions = {
    algorithms: ALLOWED_ALGORITHMS,
    ...(issuer ? { issuer } : {}),
  };

  async function verify(token) {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedError('Token de acesso ausente.');
    }

    try {
      const { payload } = await jwtVerify(token, jwksKeySet, verifyOptions);
      return toAuthenticatedUser(payload);
    } catch {
      throw new UnauthorizedError('Token de acesso inválido ou expirado.');
    }
  }

  return Object.freeze({ verify });
}
