import { buildApp } from './app.js';
import { createJwksKeySet } from './auth/jwks-provider.js';
import { createTokenVerifier } from './auth/token-verifier.js';
import { loadConfig } from './config/env.js';
import { createInfluxReadingsRepository } from './influx/influx-readings-repository.js';

async function start() {
  const config = loadConfig();

  const jwksKeySet = createJwksKeySet({
    jwksUrl: config.auth.jwksUrl,
    verifyTls: config.auth.jwksVerifyTls,
    cacheTtlMs: config.auth.jwksCacheTtlMs,
    requestTimeoutMs: config.auth.jwksRequestTimeoutMs,
  });

  const tokenVerifier = createTokenVerifier({
    jwksKeySet,
    issuer: config.auth.issuer,
  });

  const readingsRepository = createInfluxReadingsRepository({
    url: config.influx.url,
    token: config.influx.token,
    org: config.influx.org,
    bucket: config.influx.bucket,
    measurement: config.influx.measurement,
    timeoutMs: config.influx.timeoutMs,
  });

  const app = buildApp({
    tokenVerifier,
    readingsRepository,
    logLevel: config.server.logLevel,
  });

  const shutdown = async (signal) => {
    app.log.info({ signal }, 'Shutting down readings-service');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await app.listen({
    host: config.server.host,
    port: config.server.port,
  });
}

start().catch((error) => {
  console.error('Failed to start readings-service:', error.message);
  process.exit(1);
});
