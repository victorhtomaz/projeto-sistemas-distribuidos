export function registerHealthRoute(fastify) {
  fastify.get('/health', async () => ({ status: 'ok' }));
}
