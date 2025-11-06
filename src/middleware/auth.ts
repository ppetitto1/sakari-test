import {FastifyRequest, FastifyReply} from 'fastify';
import {env} from '../config.js';
import {createErrorResponse} from '../utils/errorHandler.js';

/**
 * Authentication middleware for API key validation
 * Checks for X-API-Key header and validates against configured API key
 */
export async function apiKeyAuth(request: FastifyRequest, reply: FastifyReply) {
  // Skip authentication if API_KEY is not configured
  if (!env.API_KEY || env.API_KEY.trim().length === 0) {
    return; // No authentication required
  }

  const apiKey = request.headers['x-api-key'] as string | undefined;

  if (!apiKey || apiKey.trim().length === 0) {
    const errorResponse = createErrorResponse('UNAUTHORIZED', 'API key is required. Please provide X-API-Key header.');
    return reply.code(401).send(errorResponse);
  }

  if (apiKey !== env.API_KEY) {
    const errorResponse = createErrorResponse('UNAUTHORIZED', 'Invalid API key.');
    return reply.code(401).send(errorResponse);
  }

  // Authentication successful, continue
}

