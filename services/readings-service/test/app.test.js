import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { buildApp } from '../src/app.js';
import { createTokenVerifier } from '../src/auth/token-verifier.js';
import { UpstreamServiceError } from '../src/domain/errors.js';

async function createTestAuthContext() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = 'test-key-1';
  publicJwk.alg = 'RS256';
  publicJwk.use = 'sig';

  const jwksKeySet = createLocalJWKSet({ keys: [publicJwk] });
  const tokenVerifier = createTokenVerifier({ jwksKeySet });

  async function signToken({ role = 'user', expiresIn = '15m' } = {}) {
    return new SignJWT({ sub: 'user-123', email: 'user@ufrrj.local', role })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key-1' })
      .setIssuedAt()
      .setExpirationTime(expiresIn)
      .sign(privateKey);
  }

  return { tokenVerifier, signToken };
}

test('GET /health returns 200 without authentication', async () => {
  const { tokenVerifier } = await createTestAuthContext();
  const app = buildApp({
    tokenVerifier,
    readingsRepository: { async findReadings() { return []; } },
    logLevel: 'silent',
  });

  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
  await app.close();
});

test('GET /readings returns 401 when Authorization header is missing or invalid', async () => {
  const { tokenVerifier } = await createTestAuthContext();
  const app = buildApp({
    tokenVerifier,
    readingsRepository: { async findReadings() { return []; } },
    logLevel: 'silent',
  });

  const missingResponse = await app.inject({ method: 'GET', url: '/readings' });
  assert.equal(missingResponse.statusCode, 401);
  assert.match(missingResponse.json().detail, /Authorization/i);

  const invalidResponse = await app.inject({
    method: 'GET',
    url: '/readings?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z',
    headers: { authorization: 'Bearer not-a-jwt' },
  });
  assert.equal(invalidResponse.statusCode, 401);
  assert.equal(invalidResponse.json().detail, 'Token de acesso inválido ou expirado.');

  await app.close();
});

test('GET /readings returns 200 with structured JSON for authenticated user and admin', async () => {
  const { tokenVerifier, signToken } = await createTestAuthContext();
  const sampleReadings = [
    {
      timestamp: '2026-12-01T00:00:00.000Z',
      device: 'sensor-01',
      temperature: 23.45,
      humidity: 68.12,
      pressure: 101325.4,
      rssi: -62,
    },
  ];

  let capturedQuery = null;
  const app = buildApp({
    tokenVerifier,
    readingsRepository: {
      async findReadings(query) {
        capturedQuery = query;
        return sampleReadings;
      },
    },
    logLevel: 'silent',
  });

  for (const role of ['user', 'admin']) {
    const token = await signToken({ role });
    const response = await app.inject({
      method: 'GET',
      url: '/readings?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z&device=sensor-01&window=1h',
      headers: { authorization: `Bearer ${token}` },
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-02T00:00:00.000Z',
      window: '1h',
      count: 1,
      readings: sampleReadings,
    });
    assert.equal(capturedQuery.device, 'sensor-01');
    assert.equal(capturedQuery.window, '1h');
  }

  await app.close();
});

test('GET /readings validates schema via Fastify Ajv and handles upstream 502 errors', async () => {
  const { tokenVerifier, signToken } = await createTestAuthContext();
  const token = await signToken({ role: 'user' });

  const app = buildApp({
    tokenVerifier,
    readingsRepository: {
      async findReadings() {
        throw new UpstreamServiceError('InfluxDB indisponível.');
      },
    },
    logLevel: 'silent',
  });

  const invalidCases = [
    ['/readings', /obrigatório/],
    ['/readings?from=2026-02-30T00:00:00Z&to=2026-03-01T00:00:00Z', /ISO 8601/],
    ['/readings?from=2026-12-02T00:00:00Z&to=2026-12-01T00:00:00Z', /maior ou igual/],
    ['/readings?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z&device=bad"|>drop()', /device/],
    ['/readings?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z&window=0m', /duração válida/],
  ];

  for (const [url, expectedPattern] of invalidCases) {
    const response = await app.inject({
      method: 'GET',
      url,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.statusCode, 400);
    assert.match(response.json().detail, expectedPattern);
  }

  const upstreamErrorResponse = await app.inject({
    method: 'GET',
    url: '/readings?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(upstreamErrorResponse.statusCode, 502);
  assert.equal(upstreamErrorResponse.json().detail, 'InfluxDB indisponível.');

  await app.close();
});
