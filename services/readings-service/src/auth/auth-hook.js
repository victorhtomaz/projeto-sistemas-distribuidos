import { UnauthorizedError } from '../domain/errors.js';

function extractBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') {
    return null;
  }

  const [scheme, token, ...extra] = authorizationHeader.trim().split(/\s+/);
  if (extra.length > 0 || !scheme || !token || scheme.toLowerCase() !== 'bearer') {
    return null;
  }

  return token;
}

export function createAuthHook(tokenVerifier) {
  return async function requireAuthenticatedUser(request) {
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedError('Cabeçalho Authorization ausente ou malformado.');
    }

    request.user = await tokenVerifier.verify(token);
  };
}
