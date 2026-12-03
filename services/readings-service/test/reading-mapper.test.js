import assert from 'node:assert/strict';
import test from 'node:test';
import { mapInfluxRowsToReadings } from '../src/influx/reading-mapper.js';

test('mapInfluxRowsToReadings maps pivoted InfluxDB rows cleanly', () => {
  const readings = mapInfluxRowsToReadings([
    {
      _time: '2026-12-01T12:00:00Z',
      device: 'sensor-01',
      temperature: 24.5678,
      humidity: 68.123,
      pressure: 101325.44,
      rssi: -61.6,
    },
    {
      _time: '2026-12-01T12:10:00Z',
      temperature: 25.1,
      humidity: null,
      pressure: undefined,
      rssi: -60,
    },
    {
      _time: 'invalid-date',
      temperature: 20,
    },
  ]);

  assert.equal(readings.length, 2);
  assert.deepEqual(readings[0], {
    timestamp: '2026-12-01T12:00:00.000Z',
    device: 'sensor-01',
    temperature: 24.57,
    humidity: 68.12,
    pressure: 101325.4,
    rssi: -62,
  });
  assert.deepEqual(readings[1], {
    timestamp: '2026-12-01T12:10:00.000Z',
    device: null,
    temperature: 25.1,
    humidity: null,
    pressure: null,
    rssi: -60,
  });
});
