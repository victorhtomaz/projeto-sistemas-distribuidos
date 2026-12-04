import Fastify from 'fastify';
import { createAuthHook } from './auth/auth-hook.js';
import { AppError } from './domain/errors.js';
import { formatQueryValidationError } from './domain/query-validator.js';
import { registerHealthRoute } from './routes/health-route.js';
import { registerReadingsRoute } from './routes/readings-route.js';

export function buildApp({ tokenVerifier, readingsRepository, logLevel = 'info' }) {
  const fastify = Fastify({
    logger: logLevel === 'silent' ? false : { level: logLevel },
  });

  fastify.decorateRequest('user', null);

  fastify.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      if (error.statusCode >= 500) {
        request.log.error({ err: error.cause ?? error }, error.detail);
      }
      return reply.status(error.statusCode).send({ detail: error.detail });
    }

    if (error.validation) {
      return reply.status(400).send({ detail: formatQueryValidationError(error.validation) });
    }

    request.log.error({ err: error }, 'Unhandled application error');
    return reply.status(500).send({ detail: 'Erro interno do servidor.' });
  });

  const authHook = createAuthHook(tokenVerifier);

  registerHealthRoute(fastify);
  registerReadingsRoute(fastify, { authHook, readingsRepository });

  return fastify;
}
