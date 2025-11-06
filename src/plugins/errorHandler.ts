import {FastifyError, FastifyInstance, FastifyReply, FastifyRequest} from 'fastify';
import {ZodError} from 'zod';
import {
  createErrorResponse,
  ErrorCode_InternalServerError,
  getErrorCodeFromStatus,
  getStatusCodeFromError,
  handleHttpError,
  handleValidationError,
  hasStatusCode,
  isZodError,
} from '../utils/errorHandler.js';
import {Logger} from '../utils/logger.js';

/**
 * Fastify error handler plugin
 * Standardizes all error responses to {error: {code, message}} format
 */
export async function errorHandlerPlugin(fastify: FastifyInstance) {
  fastify.setErrorHandler(async (error: FastifyError | Error, request: FastifyRequest, reply: FastifyReply) => {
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
      debug: (msg: string) => {
        try {
          if (fastify.log && typeof (fastify.log as any).debug === 'function') {
            (fastify.log as any).debug(msg);
          }
        } catch {
          // Ignore logger errors
        }
      },
      warn: (msg: string, err?: Error) => {
        try {
          if (fastify.log && typeof (fastify.log as any).warn === 'function') {
            (fastify.log as any).warn({msg, err});
          }
        } catch {
          // Ignore logger errors
        }
      },
      error: async (msg: string, err?: Error) => {
        try {
          if (fastify.log && typeof (fastify.log as any).error === 'function') {
            (fastify.log as any).error({msg, err});
          }
        } catch {
          // Ignore logger errors
        }
      },
      errorLocal: (msg: string, err?: Error) => {
        try {
          if (fastify.log && typeof (fastify.log as any).error === 'function') {
            (fastify.log as any).error({msg, err});
          }
        } catch {
          // Ignore logger errors
        }
      },
      setContext: () => {
        // No-op
      },
      close: () => {
        // No-op
      },
    };

    // Build error context with full request details
    const errorContext: any = {
      method: request.method,
      url: request.url,
      path: (request as any).routerPath || request.url,
      query: request.query,
      params: request.params,
      ip: request.ip || request.socket.remoteAddress || 'unknown',
      errorMessage: error instanceof Error ? error.message : String(error),
      errorName: error instanceof Error ? error.name : 'Unknown',
    };

    // Add stack trace if available
    if (error instanceof Error && error.stack) {
      errorContext.stackTrace = error.stack;
    }

    // Add request body if available (but limit size for security)
    if (request.body) {
      const bodyStr = JSON.stringify(request.body);
      errorContext.body = bodyStr.length > 1000 ? bodyStr.substring(0, 1000) + '... (truncated)' : bodyStr;
    }

    // Add HTTP error details if available
    const httpError = error as any;
    if (httpError.statusCode || httpError.response) {
      errorContext.statusCode = httpError.statusCode || httpError.response?.status;
      if (httpError.response?.body) {
        const responseBodyStr = JSON.stringify(httpError.response.body);
        errorContext.responseBody = responseBodyStr.length > 500 ? responseBodyStr.substring(0, 500) + '... (truncated)' : responseBodyStr;
      }
    }

    // Log the error with full context (safely)
    await safeLogger.error(`Error handling request ${request.method} ${request.url}`, error);
    safeLogger.debug(`Error context: ${JSON.stringify(errorContext)}`);

    // Handle Zod validation errors
    if (isZodError(error)) {
      const errorResponse = handleValidationError(error, safeLogger);
      return reply.code(400).send(errorResponse);
    }

    // Handle HTTP errors (from HttpClient or similar)
    if (hasStatusCode(error)) {
      const errorResponse = handleHttpError(error, safeLogger);
      const statusCode = getStatusCodeFromError(error);
      return reply.code(statusCode).send(errorResponse);
    }

    // Handle Fastify validation errors
    const fastifyError = error as FastifyError;
    if (fastifyError.validation) {
      const validationErrors = fastifyError.validation.map((v) => `${v.instancePath || 'root'}: ${v.message || 'Invalid value'}`).join('; ');
      const errorResponse = createErrorResponse('VALIDATION_ERROR', `Validation failed: ${validationErrors}`);
      return reply.code(400).send(errorResponse);
    }

    // Handle Fastify errors with status code
    if (fastifyError.statusCode) {
      const code = getErrorCodeFromStatus(fastifyError.statusCode);
      const errorResponse = createErrorResponse(code, fastifyError.message || 'An error occurred');
      return reply.code(fastifyError.statusCode).send(errorResponse);
    }

    // Default: Internal server error
    const errorMessage = error instanceof Error ? error.message : 'An error occurred';
    const errorResponse = createErrorResponse(
      ErrorCode_InternalServerError,
      process.env.NODE_ENV === 'production' ? 'An internal server error occurred' : errorMessage,
    );
    return reply.code(500).send(errorResponse);
  });
}
