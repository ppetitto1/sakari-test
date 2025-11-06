import {ZodError} from 'zod';
import {Logger} from './logger.js';
import {ErrorCode_Forbidden, ErrorCode_InternalServerError, ErrorCode_InvalidRequest, ErrorCode_NotFound, ErrorResponse, RealAny} from './models.js';

// Additional error codes
export const ErrorCode_ExternalApiError = 'EXTERNAL_API_ERROR';
export const ErrorCode_ValidationError = 'VALIDATION_ERROR';
export const ErrorCode_ServiceUnavailable = 'SERVICE_UNAVAILABLE';
export const ErrorCode_Unauthorized = 'Unauthorized';
export const ErrorCode_RateLimitExceeded = 'RATE_LIMIT_EXCEEDED';

// Re-export ErrorCode_InternalServerError for convenience
export {ErrorCode_InternalServerError};

/**
 * Creates a standardized error response object
 */
export function createErrorResponse(code: string, message: string): ErrorResponse {
  return {
    error: {
      code,
      message,
    },
  };
}

/**
 * Maps HTTP status codes to error codes
 */
export function getErrorCodeFromStatus(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return ErrorCode_InvalidRequest;
    case 401:
      return ErrorCode_Unauthorized;
    case 403:
      return ErrorCode_Forbidden;
    case 404:
      return ErrorCode_NotFound;
    case 429:
      return ErrorCode_RateLimitExceeded;
    case 503:
      return ErrorCode_ServiceUnavailable;
    case 500:
    case 502:
    case 504:
      return ErrorCode_InternalServerError;
    default:
      if (statusCode >= 500) {
        return ErrorCode_InternalServerError;
      }
      if (statusCode >= 400) {
        return ErrorCode_InvalidRequest;
      }
      return ErrorCode_InternalServerError;
  }
}

/**
 * Handles HTTP errors from external APIs or network issues
 */
export function handleHttpError(error: Error, logger?: Logger): ErrorResponse {
  const err = error as RealAny;
  const statusCode = err.statusCode || err.response?.status || 500;
  const code = getErrorCodeFromStatus(statusCode);

  // Extract message from error
  let message = error.message || 'An error occurred';

  // If it's an external API error, provide a more user-friendly message
  if (statusCode >= 500 && err.response) {
    message = 'External service temporarily unavailable. Please try again later.';
  }

  if (logger) {
    logger.error(`HTTP error [${statusCode}]: ${error.message}`, error);
  }

  return createErrorResponse(code, message);
}

/**
 * Handles Zod validation errors
 */
export function handleValidationError(error: ZodError, logger?: Logger): ErrorResponse {
  const issues = error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
    return `${path}: ${issue.message}`;
  });

  const message = `Validation failed: ${issues.join('; ')}`;

  if (logger) {
    logger.warn(`Validation error: ${message}`);
  }

  return createErrorResponse(ErrorCode_ValidationError, message);
}

/**
 * Checks if an error is a Zod validation error
 */
export function isZodError(error: unknown): error is ZodError {
  return error instanceof ZodError;
}

/**
 * Checks if an error has a status code (HTTP error)
 */
export function hasStatusCode(error: unknown): error is Error & {statusCode?: number; response?: {status?: number}} {
  if (!(error instanceof Error)) {
    return false;
  }
  const err = error as RealAny;
  return typeof err.statusCode === 'number' || typeof err.response?.status === 'number';
}

/**
 * Gets status code from error, defaults to 500
 */
export function getStatusCodeFromError(error: unknown): number {
  if (hasStatusCode(error)) {
    return error.statusCode || error.response?.status || 500;
  }
  return 500;
}
