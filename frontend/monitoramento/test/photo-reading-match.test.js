import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attachNearestReadings,
  expandRangeForMatching,
  filterReadingsInRange,
  formatTimeDelta,
  NEAREST_READING_MAX_DIFF_MS,
} from '../src/utils/photo-reading-match.js';

function makeReading(iso, temperature = 24.5, device = 'sensor-01') {
  return {
    timestamp: iso,
    device,
    temperature,
    humidity: 68.0,
    pressure: 101325,
    rssi: -62,
  };
}

function makePhoto(id, iso) {
  return {
    id,
    captured_at: iso,
    status: 'concluida',
    detections: [],
    ocr_executed: false,
    ocr_text: null,
    error: null,
    image_url: `/api/photos/${id}/image`,
  };
}

test('expandRangeForMatching expands from and to by margin', () => {
  const from = new Date('2026-12-01T10:00:00.000Z');
  const to = new Date('2026-12-01T12:00:00.000Z');

  const expanded = expandRangeForMatching({ from, to });
  assert.equal(expanded.from.toISOString(), '2026-12-01T09:50:00.000Z');
  assert.equal(expanded.to.toISOString(), '2026-12-01T12:10:00.000Z');
  assert.equal(NEAREST_READING_MAX_DIFF_MS, 10 * 60 * 1000);
});

test('filterReadingsInRange keeps only readings inside inclusive [from, to]', () => {
  const from = new Date('2026-12-01T10:00:00.000Z');
  const to = new Date('2026-12-01T12:00:00.000Z');
  const readings = [
    makeReading('2026-12-01T09:59:59.999Z', 20),
    makeReading('2026-12-01T10:00:00.000Z', 21),
    makeReading('2026-12-01T11:00:00.000Z', 22),
    makeReading('2026-12-01T12:00:00.000Z', 23),
    makeReading('2026-12-01T12:00:00.001Z', 24),
    makeReading('invalid-date', 25),
  ];

  const filtered = filterReadingsInRange(readings, { from, to });
  assert.deepEqual(
    filtered.map((item) => item.temperature),
    [21, 22, 23]
  );
});

test('attachNearestReadings matches exact, previous, and next readings within 10 min', () => {
  const readings = [
    makeReading('2026-12-01T10:00:00.000Z', 21.0),
    makeReading('2026-12-01T10:10:00.000Z', 22.0),
    makeReading('2026-12-01T10:20:00.000Z', 23.0),
  ];
  const photos = [
    makePhoto('exact', '2026-12-01T10:10:00.000Z'),
    makePhoto('closer-prev', '2026-12-01T10:03:00.000Z'),
    makePhoto('closer-next', '2026-12-01T10:17:00.000Z'),
    makePhoto('tie-prefers-prev', '2026-12-01T10:05:00.000Z'),
  ];

  const matched = attachNearestReadings(photos, readings);

  assert.equal(matched[0].nearestReading.reading.temperature, 22.0);
  assert.equal(matched[0].nearestReading.diffMs, 0);

  assert.equal(matched[1].nearestReading.reading.temperature, 21.0);
  assert.equal(matched[1].nearestReading.diffMs, 3 * 60 * 1000);

  assert.equal(matched[2].nearestReading.reading.temperature, 23.0);
  assert.equal(matched[2].nearestReading.diffMs, 3 * 60 * 1000);

  assert.equal(matched[3].nearestReading.reading.temperature, 21.0);
  assert.equal(matched[3].nearestReading.diffMs, 5 * 60 * 1000);
});

test('attachNearestReadings enforces exact 10 minute boundary', () => {
  const readings = [makeReading('2026-12-01T10:00:00.000Z', 25.0)];
  const photos = [
    makePhoto('at-limit', '2026-12-01T10:10:00.000Z'),
    makePhoto('over-limit', '2026-12-01T10:10:00.001Z'),
    makePhoto('before-limit', '2026-12-01T09:50:00.000Z'),
    makePhoto('before-over', '2026-12-01T09:49:59.999Z'),
  ];

  const matched = attachNearestReadings(photos, readings);

  assert.equal(matched[0].nearestReading?.reading.temperature, 25.0);
  assert.equal(matched[1].nearestReading, null);
  assert.equal(matched[2].nearestReading?.reading.temperature, 25.0);
  assert.equal(matched[3].nearestReading, null);
});

test('attachNearestReadings handles unsorted readings, invalid dates, and empty list', () => {
  const unsorted = [
    makeReading('2026-12-01T10:30:00.000Z', 26.0),
    makeReading('not-a-date', 99.0),
    makeReading('2026-12-01T10:00:00.000Z', 21.0),
  ];
  const photo = makePhoto('p1', '2026-12-01T10:28:00.000Z');

  const [matched] = attachNearestReadings([photo], unsorted);
  assert.equal(matched.nearestReading?.reading.temperature, 26.0);
  assert.equal(photo.nearestReading, undefined);

  const [noReadings] = attachNearestReadings([photo], []);
  assert.equal(noReadings.nearestReading, null);
  assert.equal(noReadings.readingsUnavailable, false);
});

test('attachNearestReadings propagates readingsUnavailable flag without mutating photos', () => {
  const photo = makePhoto('p1', '2026-12-01T10:00:00.000Z');
  const [matched] = attachNearestReadings([photo], [], { readingsUnavailable: true });

  assert.equal(matched.nearestReading, null);
  assert.equal(matched.readingsUnavailable, true);
  assert.equal(photo.readingsUnavailable, undefined);
});

test('formatTimeDelta formats milliseconds into human-readable pt-BR labels', () => {
  assert.equal(formatTimeDelta(0), 'no instante');
  assert.equal(formatTimeDelta(500), 'no instante');
  assert.equal(formatTimeDelta(15_000), '< 1 min');
  assert.equal(formatTimeDelta(59_999), '< 1 min');
  assert.equal(formatTimeDelta(60_000), '±1 min');
  assert.equal(formatTimeDelta(180_000), '±3 min');
  assert.equal(formatTimeDelta(600_000), '±10 min');
  assert.equal(formatTimeDelta(-1), '—');
});
