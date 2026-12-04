import { createRemoteJWKSet, customFetch } from 'jose';
import { Agent, fetch as undiciFetch } from 'undici';

export function createJwksKeySet({
  jwksUrl,
  verifyTls = true,
  cacheTtlMs = 300_000,
  requestTimeoutMs = 5_000,
}) {
  const dispatcher = verifyTls
    ? undefined
    : new Agent({ connect: { rejectUnauthorized: false } });

  const options = {
    cacheMaxAge: cacheTtlMs,
    timeoutDuration: requestTimeoutMs,
    ...(dispatcher
      ? {
          [customFetch]: (url, init) => undiciFetch(url, { ...init, dispatcher }),
        }
      : {}),
  };

  return createRemoteJWKSet(new URL(jwksUrl), options);
}
