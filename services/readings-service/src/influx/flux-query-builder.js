import { flux, fluxDateTime, fluxDuration, fluxExpression } from '@influxdata/influxdb-client';

const SENSOR_FIELDS = Object.freeze(['temperature', 'humidity', 'pressure', 'rssi']);

export function buildReadingsFluxQuery({
  bucket,
  measurement,
  fromDate,
  toDate,
  device = null,
  window = null,
}) {
  // Flux range() stop is exclusive; +1ms preserves inclusive 'to' semantics.
  const exclusiveStopIso = new Date(toDate.getTime() + 1).toISOString();
  const fieldPredicate = fluxExpression(
    SENSOR_FIELDS.map((fieldName) => `r._field == "${fieldName}"`).join(' or ')
  );

  const deviceClause = device
    ? flux`\n  |> filter(fn: (r) => r.device == ${device})`
    : flux``;

  const aggregateClause = window
    ? flux`\n  |> aggregateWindow(every: ${fluxDuration(window)}, fn: mean, createEmpty: false)`
    : flux``;

  return flux`from(bucket: ${bucket})
  |> range(start: ${fluxDateTime(fromDate.toISOString())}, stop: ${fluxDateTime(exclusiveStopIso)})
  |> filter(fn: (r) => r._measurement == ${measurement})
  |> filter(fn: (r) => ${fieldPredicate})${deviceClause}${aggregateClause}
  |> pivot(rowKey: ["_time"], columnKey: ["_field"], valueColumn: "_value")
  |> group()
  |> sort(columns: ["_time"], desc: false)`;
}
