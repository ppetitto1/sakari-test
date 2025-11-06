import {FastifyInstance, FastifyRequest, FastifyReply} from 'fastify';
import {Logger} from '../utils/logger.js';

/**
 * Request logging plugin
 * Logs all API requests at INFO level with method, path, and query parameters
 */
export async function requestLoggingPlugin(fastify: FastifyInstance) {
  // Create a safe logger wrapper that won't throw errors
  const safeLogger: Logger = {
    info: (msg: string) => {
      try {
        if (fastify.log && typeof (fastify.log as any).info === 'function') {
          (fastify.log as any).info(msg);
        }
      } catch {
        // Ignore logger errors
      }
    },
    debug: () => {
      // No-op for request logging
    },
    warn: () => {
      // No-op for request logging
    },
    error: async () => {
      // No-op for request logging
    },
    errorLocal: () => {
      // No-op for request logging
    },
    setContext: () => {
      // No-op
    },
    close: () => {
      // No-op
    },
  };

  // Store start time for each request
  const requestStartTimes = new WeakMap<FastifyRequest, number>();

  // Log incoming requests
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const method = request.method;
    const url = request.url;
    const query = request.query ? JSON.stringify(request.query) : '{}';
    const ip = request.ip || request.socket.remoteAddress || 'unknown';

    // Store start time for this request
    requestStartTimes.set(request, Date.now());

    safeLogger.info(`[${method}] ${url} - query: ${query} - ip: ${ip}`);
  });

  // Log response completion with status code and duration
  fastify.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    const method = request.method;
    const url = request.url;
    const statusCode = reply.statusCode;
    const startTime = requestStartTimes.get(request);
    const responseTime = startTime ? Date.now() - startTime : 0;

    safeLogger.info(`[${method}] ${url} - ${statusCode} - ${responseTime.toFixed(2)}ms`);
  });
}

