import assert from 'node:assert/strict';
import test from 'node:test';
import { createJwksKeySet } from '../src/auth/jwks-provider.js';

test('createJwksKeySet builds a jose remote key set with and without TLS verification', () => {
  const strictKeySet = createJwksKeySet({
    jwksUrl: 'https://auth-service:8081/.well-known/jwks',
    verifyTls: true,
  });
  const devKeySet = createJwksKeySet({
    jwksUrl: 'https://auth-service:8081/.well-known/jwks',
    verifyTls: false,
  });

  assert.equal(typeof strictKeySet, 'function');
  assert.equal(typeof devKeySet, 'function');
});
