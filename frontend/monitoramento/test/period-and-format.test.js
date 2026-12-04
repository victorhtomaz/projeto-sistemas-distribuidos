import assert from 'node:assert/strict';
import test from 'node:test';
import { formatRoleLabels } from '../src/utils/format.js';
import {
  fromDatetimeLocalEndValue,
  fromDatetimeLocalValue,
  rangeFromPreset,
  toDatetimeLocalValue,
} from '../src/utils/period.js';
import { describeOcr } from '../src/utils/photo-labels.js';
import { computeMetricStats, sortReadingsByTimestamp } from '../src/utils/reading-format.js';

test('fromDatetimeLocalEndValue covers the entire selected minute inclusively', () => {
  const start = fromDatetimeLocalValue('2026-12-03T16:14');
  const end = fromDatetimeLocalEndValue('2026-12-03T16:14');

  assert.equal(start.getSeconds(), 0);
  assert.equal(start.getMilliseconds(), 0);
  assert.equal(end.getSeconds(), 59);
  assert.equal(end.getMilliseconds(), 999);
  assert.equal(end.getTime() - start.getTime(), 59_999);
  assert.equal(fromDatetimeLocalEndValue(''), null);
});

test('rangeFromPreset and inclusive end preserve readings from the current minute', () => {
  const now = new Date();
  const { from, to } = rangeFromPreset('24h');
  const parsedFrom = fromDatetimeLocalValue(toDatetimeLocalValue(from));
  const parsedTo = fromDatetimeLocalEndValue(toDatetimeLocalValue(to));

  assert.ok(parsedFrom <= parsedTo);
  assert.ok(now.getTime() <= parsedTo.getTime());
});

test('computeMetricStats finds latest reading by timestamp regardless of array order', () => {
  const readings = [
    { timestamp: '2026-12-03T12:00:00.000Z', temperature: 25.0 },
    { timestamp: '2026-12-03T14:00:00.000Z', temperature: 27.5 },
    { timestamp: '2026-12-03T10:00:00.000Z', temperature: 21.0 },
  ];

  const stats = computeMetricStats(readings, 'temperature');
  assert.equal(stats.latest, 27.5);
  assert.equal(stats.latestTimestamp, '2026-12-03T14:00:00.000Z');
  assert.equal(stats.min, 21.0);
  assert.equal(stats.max, 27.5);
  assert.equal(stats.count, 3);
});

test('sortReadingsByTimestamp sorts ascending without mutating input', () => {
  const readings = [
    { timestamp: '2026-12-03T14:00:00.000Z', id: 2 },
    { timestamp: '2026-12-03T10:00:00.000Z', id: 1 },
    { timestamp: '2026-12-03T18:00:00.000Z', id: 3 },
  ];

  const sorted = sortReadingsByTimestamp(readings);
  assert.deepEqual(
    sorted.map((r) => r.id),
    [1, 2, 3]
  );
  assert.equal(readings[0].id, 2);
});

test('describeOcr avoids exposing technical OCR jargon to end users', () => {
  const noObjects = describeOcr({ status: 'concluida', ocr_executed: false, ocr_text: null });
  assert.equal(noObjects.muted, true);
  assert.equal(/ocr/i.test(noObjects.text), false);

  const noText = describeOcr({ status: 'concluida', ocr_executed: true, ocr_text: '' });
  assert.equal(noText.muted, true);
  assert.equal(/ocr/i.test(noText.text), false);

  const withText = describeOcr({ status: 'concluida', ocr_executed: true, ocr_text: 'LOTE A-12' });
  assert.equal(withText.muted, false);
  assert.equal(withText.text, 'LOTE A-12');
});

test('formatRoleLabels normalizes single and array roles into friendly labels', () => {
  assert.deepEqual(formatRoleLabels('admin'), ['Administrador']);
  assert.deepEqual(formatRoleLabels('user'), ['Usuário']);
  assert.deepEqual(formatRoleLabels(['admin', 'user']), ['Administrador', 'Usuário']);
  assert.deepEqual(formatRoleLabels(null), []);
});
