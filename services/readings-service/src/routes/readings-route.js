import { normalizeReadingsQuery, READINGS_QUERY_SCHEMA } from '../domain/query-validator.js';

export function registerReadingsRoute(fastify, { authHook, readingsRepository }) {
  fastify.get(
    '/readings',
    {
      onRequest: authHook,
      schema: {
        querystring: READINGS_QUERY_SCHEMA,
      },
    },
    async (request) => {
      const query = normalizeReadingsQuery(request.query);
      const readings = await readingsRepository.findReadings(query);

      return {
        from: query.fromIso,
        to: query.toIso,
        window: query.window,
        count: readings.length,
        readings,
      };
    }
  );
}
