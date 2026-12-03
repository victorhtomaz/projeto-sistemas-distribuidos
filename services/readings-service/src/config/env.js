import { existsSync, readFileSync } from 'node:fs';

function parseBoolean(value, fallback) {
  if (value === undefined || value === '') {
    return fallback;
  }
  return value.trim().toLowerCase() === 'true';
}

function parsePositiveInteger(value, fallback, envName) {
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid positive integer for ${envName}: "${value}"`);
  }
  return parsed;
}

function resolveInfluxReadToken(env) {
  const directToken = env.INFLUXDB_READ_TOKEN?.trim();
  if (directToken) {
    return directToken;
  }

  const tokenFilePath = env.INFLUXDB_READ_TOKEN_FILE?.trim() || '/tokens/read-token';
  if (existsSync(tokenFilePath)) {
    const fileToken = readFileSync(tokenFilePath, 'utf8').trim();
    if (fileToken) {
      return fileToken;
    }
  }

  throw new Error(
    `Missing InfluxDB read-only token. Set INFLUXDB_READ_TOKEN or provision "${tokenFilePath}".`
  );
}

export function loadConfig(env = process.env) {
  return Object.freeze({
    server: Object.freeze({
      host: env.HOST?.trim() || '0.0.0.0',
      port: parsePositiveInteger(env.PORT, 8001, 'PORT'),
      logLevel: env.LOG_LEVEL?.trim() || 'info',
    }),
    influx: Object.freeze({
      url: env.INFLUXDB_URL?.trim() || 'http://influxdb:8086',
      org: env.INFLUXDB_ORG?.trim() || 'ufrrj',
      bucket: env.INFLUXDB_BUCKET?.trim() || 'horticultura',
      measurement: env.INFLUXDB_MEASUREMENT?.trim() || 'measurements',
      token: resolveInfluxReadToken(env),
      timeoutMs: parsePositiveInteger(env.INFLUXDB_TIMEOUT_MS, 10_000, 'INFLUXDB_TIMEOUT_MS'),
    }),
    auth: Object.freeze({
      jwksUrl: env.AUTH_JWKS_URL?.trim() || 'https://auth-service:8081/.well-known/jwks',
      jwksVerifyTls: parseBoolean(env.AUTH_JWKS_VERIFY_TLS, true),
      issuer: env.AUTH_ISSUER?.trim() || null,
      jwksCacheTtlMs: parsePositiveInteger(
        env.AUTH_JWKS_CACHE_TTL_MS,
        300_000,
        'AUTH_JWKS_CACHE_TTL_MS'
      ),
      jwksRequestTimeoutMs: parsePositiveInteger(
        env.AUTH_JWKS_TIMEOUT_MS,
        5_000,
        'AUTH_JWKS_TIMEOUT_MS'
      ),
    }),
  });
}
