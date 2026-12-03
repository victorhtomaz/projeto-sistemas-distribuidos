import assert from 'node:assert/strict';
import test from 'node:test';
import { ValidationError } from '../src/domain/errors.js';
import { normalizeReadingsQuery } from '../src/domain/query-validator.js';

test('normalizeReadingsQuery parses ISO timestamps with optional device and window', () => {
  const result = normalizeReadingsQuery({
    from: '2026-12-01T00:00:00Z',
    to: '2026-12-02T00:00:00Z',
    device: 'sensor-01',
    window: '1h',
  });

  assert.equal(result.fromIso, '2026-12-01T00:00:00.000Z');
  assert.equal(result.toIso, '2026-12-02T00:00:00.000Z');
  assert.equal(result.device, 'sensor-01');
  assert.equal(result.window, '1h');
});

test('normalizeReadingsQuery treats naive ISO timestamps as UTC', () => {
  const result = normalizeReadingsQuery({
    from: '2026-12-01T10:00:00',
    to: '2026-12-01T12:00:00',
  });

  assert.equal(result.fromIso, '2026-12-01T10:00:00.000Z');
  assert.equal(result.toIso, '2026-12-01T12:00:00.000Z');
  assert.equal(result.device, null);
  assert.equal(result.window, null);
});

test('normalizeReadingsQuery rejects inverted time range and invalid dates', () => {
  assert.throws(
    () =>
      normalizeReadingsQuery({
        from: '2026-12-02T00:00:00Z',
        to: '2026-12-01T00:00:00Z',
      }),
    ValidationError
  );

  assert.throws(
    () =>
      normalizeReadingsQuery({
        from: 'not-a-date',
        to: '2026-12-01T00:00:00Z',
      }),
    ValidationError
  );
});
