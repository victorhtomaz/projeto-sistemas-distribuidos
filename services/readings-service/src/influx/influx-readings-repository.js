import { InfluxDB } from '@influxdata/influxdb-client';
import { UpstreamServiceError } from '../domain/errors.js';
import { buildReadingsFluxQuery } from './flux-query-builder.js';
import { mapInfluxRowsToReadings } from './reading-mapper.js';

export function createInfluxReadingsRepository({
  url,
  token,
  org,
  bucket,
  measurement,
  timeoutMs = 10_000,
  queryApi: injectedQueryApi = null,
}) {
  const queryApi =
    injectedQueryApi ??
    new InfluxDB({
      url,
      token,
      timeout: timeoutMs,
    }).getQueryApi(org);

  async function findReadings({ fromDate, toDate, device = null, window = null }) {
    const fluxQuery = buildReadingsFluxQuery({
      bucket,
      measurement,
      fromDate,
      toDate,
      device,
      window,
    });

    try {
      const rows = await queryApi.collectRows(fluxQuery);
      return mapInfluxRowsToReadings(rows);
    } catch (error) {
      throw new UpstreamServiceError('Falha ao consultar as leituras dos sensores no InfluxDB.', {
        cause: error,
      });
    }
  }

  return Object.freeze({ findReadings });
}
