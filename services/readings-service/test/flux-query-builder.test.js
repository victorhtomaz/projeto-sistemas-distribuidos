import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReadingsFluxQuery } from '../src/influx/flux-query-builder.js';

test('buildReadingsFluxQuery builds raw query with inclusive stop offset', () => {
  const fluxQuery = buildReadingsFluxQuery({
    bucket: 'horticultura',
    measurement: 'measurements',
    fromDate: new Date('2026-12-01T00:00:00.000Z'),
    toDate: new Date('2026-12-01T01:00:00.000Z'),
  });

  const text = fluxQuery.toString();
  assert.match(text, /from\(bucket: "horticultura"\)/);
  assert.match(text, /start: time\(v: "2026-12-01T00:00:00\.000Z"\)/);
  assert.match(text, /stop: time\(v: "2026-12-01T01:00:00\.001Z"\)/);
  assert.match(text, /r\._measurement == "measurements"/);
  assert.doesNotMatch(text, /r\.device ==/);
  assert.doesNotMatch(text, /aggregateWindow/);
  assert.match(text, /pivot\(rowKey: \["\_time"\], columnKey: \["\_field"\], valueColumn: "_value"\)/);
});

test('buildReadingsFluxQuery includes device filter and aggregateWindow when provided', () => {
  const fluxQuery = buildReadingsFluxQuery({
    bucket: 'horticultura',
    measurement: 'measurements',
    fromDate: new Date('2026-12-01T00:00:00.000Z'),
    toDate: new Date('2026-12-02T00:00:00.000Z'),
    device: 'sensor-01',
    window: '1h',
  });

  const text = fluxQuery.toString();
  assert.match(text, /r\.device == "sensor-01"/);
  assert.match(text, /aggregateWindow\(every: duration\(v: "1h"\), fn: mean, createEmpty: false\)/);
});
