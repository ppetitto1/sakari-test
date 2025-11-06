import {FastifyInstance, FastifyRequest} from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit, {RateLimitPluginOptions} from '@fastify/rate-limit';
import cors from '@fastify/cors';
import {env} from '../config.js';
import {createErrorResponse, ErrorCode_RateLimitExceeded} from '../utils/errorHandler.js';

/**
 * Creates a standardized rate limit error response
 */
function createRateLimitErrorResponse(request: FastifyRequest, context: {statusCode: number; ban: boolean; after: string; max: number; ttl: number}) {
  const timeWindowMs = context.ttl * 1000; // Convert TTL (seconds) to milliseconds for display
  return createErrorResponse(ErrorCode_RateLimitExceeded, `Rate limit exceeded. Maximum ${context.max} requests per ${timeWindowMs}ms allowed.`);
}

/**
 * Creates a key generator for rate limiting based on IP address
 */
function createKeyGenerator() {
  return (request: any) => {
    return request.ip || request.socket.remoteAddress || 'unknown';
  };
}

/**
 * Security plugin that configures:
 * - Helmet for security headers
 * - Rate limiting with different limits for public vs protected routes
 * - CORS configuration
 */
export async function securityPlugin(fastify: FastifyInstance) {
  // Register Helmet for security headers
  await fastify.register(helmet, {
    // Sensible defaults
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  });

  // Register CORS
  await fastify.register(cors, {
    origin: true, // Allow all origins (can be configured via env if needed)
    credentials: true,
  });

  // Default rate limit configuration for all routes
  await fastify.register(rateLimit, {
    max: env.RATE_LIMIT_MAX,
    timeWindow: env.RATE_LIMIT_TIME_WINDOW_MS,
    errorResponseBuilder: createRateLimitErrorResponse,
    keyGenerator: createKeyGenerator(),
  });
}

/**
 * Rate limit configuration for public routes (search, works)
 * These routes can have higher limits since they're read-only and don't modify data
 *
 * Note: This configuration should be used when registering rate limit in a scoped context
 * for public routes. The global rate limit will still apply, but routes can override it
 * by registering rate limit again in their own scope with this configuration.
 */
export const publicRouteRateLimitConfig: RateLimitPluginOptions = {
  max: env.RATE_LIMIT_MAX * 2, // Double the limit for public routes
  timeWindow: env.RATE_LIMIT_TIME_WINDOW_MS,
  errorResponseBuilder: createRateLimitErrorResponse,
  keyGenerator: createKeyGenerator(),
};
