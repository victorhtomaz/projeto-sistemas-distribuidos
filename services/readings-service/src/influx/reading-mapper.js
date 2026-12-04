function toRoundedNumber(rawValue, decimals) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return null;
  }
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) {
    return null;
  }
  const factor = 10 ** decimals;
  return Math.round(numeric * factor) / factor;
}

function toNullableInteger(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return null;
  }
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) {
    return null;
  }
  return Math.round(numeric);
}

function toIsoTimestamp(rawTime) {
  if (!rawTime) {
    return null;
  }
  const parsed = new Date(rawTime);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function mapInfluxRowToReading(row) {
  const timestamp = toIsoTimestamp(row?._time);
  if (!timestamp) {
    return null;
  }

  const device =
    typeof row.device === 'string' && row.device.trim().length > 0 ? row.device.trim() : null;

  return {
    timestamp,
    device,
    temperature: toRoundedNumber(row.temperature, 2),
    humidity: toRoundedNumber(row.humidity, 2),
    pressure: toRoundedNumber(row.pressure, 1),
    rssi: toNullableInteger(row.rssi),
  };
}

export function mapInfluxRowsToReadings(rows) {
  const readings = [];
  for (const row of rows) {
    const mapped = mapInfluxRowToReading(row);
    if (mapped) {
      readings.push(mapped);
    }
  }
  return readings;
}
