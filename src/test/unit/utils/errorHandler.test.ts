import {
  createErrorResponse,
  getErrorCodeFromStatus,
  handleHttpError,
  handleValidationError,
  hasStatusCode,
  isZodError,
  getStatusCodeFromError,
  ErrorCode_RateLimitExceeded,
  ErrorCode_ValidationError,
} from '../../../utils/errorHandler.js';
import {MockLogger} from '../../../test/utils/mocks.js';
import {ZodError} from 'zod';
import {z} from 'zod';
import {ErrorCode_InvalidRequest, ErrorCode_NotFound, ErrorCode_InternalServerError} from '../../../utils/models.js';

describe('errorHandler', () => {
  describe('createErrorResponse', () => {
    it('should create standardized error response', () => {
      const response = createErrorResponse('TEST_ERROR', 'Test message');

      expect(response).toEqual({
        error: {
          code: 'TEST_ERROR',
          message: 'Test message',
        },
      });
    });
  });

  describe('getErrorCodeFromStatus', () => {
    it('should map 400 to InvalidRequest', () => {
      expect(getErrorCodeFromStatus(400)).toBe(ErrorCode_InvalidRequest);
    });

    it('should map 404 to NotFound', () => {
      expect(getErrorCodeFromStatus(404)).toBe(ErrorCode_NotFound);
    });

    it('should map 429 to RateLimitExceeded', () => {
      expect(getErrorCodeFromStatus(429)).toBe(ErrorCode_RateLimitExceeded);
    });

    it('should map 500 to InternalServerError', () => {
      expect(getErrorCodeFromStatus(500)).toBe(ErrorCode_InternalServerError);
    });

    it('should map 502 to InternalServerError', () => {
      expect(getErrorCodeFromStatus(502)).toBe(ErrorCode_InternalServerError);
    });

    it('should map 503 to ServiceUnavailable', () => {
      expect(getErrorCodeFromStatus(503)).toBe('SERVICE_UNAVAILABLE');
    });

    it('should map 4xx range to InvalidRequest', () => {
      expect(getErrorCodeFromStatus(422)).toBe(ErrorCode_InvalidRequest);
    });

    it('should map 5xx range to InternalServerError', () => {
      expect(getErrorCodeFromStatus(501)).toBe(ErrorCode_InternalServerError);
    });
  });

  describe('handleHttpError', () => {
    let mockLogger: MockLogger;

    beforeEach(() => {
      mockLogger = new MockLogger();
    });

    it('should handle HTTP error with statusCode', () => {
      const error = new Error('Not Found') as Error & {statusCode: number};
      error.statusCode = 404;

      const response = handleHttpError(error, mockLogger);

      expect(response.error.code).toBe(ErrorCode_NotFound);
      expect(response.error.message).toBe('Not Found');
      expect(mockLogger.getLogs('error')).toHaveLength(1);
    });

    it('should handle HTTP error with response.status', () => {
      const error = new Error('Server Error') as Error & {response?: {status: number}};
      error.response = {status: 500};

      const response = handleHttpError(error, mockLogger);

      expect(response.error.code).toBe(ErrorCode_InternalServerError);
    });

    it('should provide user-friendly message for 5xx errors', () => {
      const error = new Error('Internal Server Error') as Error & {statusCode: number; response?: {status: number}};
      error.statusCode = 500;
      error.response = {status: 500};

      const response = handleHttpError(error, mockLogger);

      expect(response.error.message).toBe('External service temporarily unavailable. Please try again later.');
    });

    it('should handle error without logger', () => {
      const error = new Error('Test') as Error & {statusCode: number};
      error.statusCode = 400;

      const response = handleHttpError(error);

      expect(response.error.code).toBe(ErrorCode_InvalidRequest);
    });
  });

  describe('handleValidationError', () => {
    let mockLogger: MockLogger;

    beforeEach(() => {
      mockLogger = new MockLogger();
    });

    it('should handle Zod validation error', () => {
      const schema = z.object({
        name: z.string().min(1),
        age: z.number().positive(),
      });

      try {
        schema.parse({name: '', age: -1});
      } catch (error) {
        const zodError = error as ZodError;
        const response = handleValidationError(zodError, mockLogger);

        expect(response.error.code).toBe(ErrorCode_ValidationError);
        expect(response.error.message).toContain('Validation failed');
        expect(mockLogger.getLogs('warn')).toHaveLength(1);
      }
    });

    it('should handle validation error without logger', () => {
      const schema = z.object({
        name: z.string().min(1),
      });

      try {
        schema.parse({name: ''});
      } catch (error) {
        const zodError = error as ZodError;
        const response = handleValidationError(zodError);

        expect(response.error.code).toBe(ErrorCode_ValidationError);
      }
    });
  });

  describe('isZodError', () => {
    it('should identify ZodError', () => {
      const schema = z.string();
      try {
        schema.parse(123);
      } catch (error) {
        expect(isZodError(error)).toBe(true);
      }
    });

    it('should return false for non-ZodError', () => {
      expect(isZodError(new Error('Test'))).toBe(false);
      expect(isZodError('string')).toBe(false);
      expect(isZodError(null)).toBe(false);
    });
  });

  describe('hasStatusCode', () => {
    it('should identify error with statusCode', () => {
      const error = new Error('Test') as Error & {statusCode: number};
      error.statusCode = 404;

      expect(hasStatusCode(error)).toBe(true);
    });

    it('should identify error with response.status', () => {
      const error = new Error('Test') as Error & {response?: {status: number}};
      error.response = {status: 500};

      expect(hasStatusCode(error)).toBe(true);
    });

    it('should return false for error without status code', () => {
      expect(hasStatusCode(new Error('Test'))).toBe(false);
      expect(hasStatusCode('string')).toBe(false);
    });
  });

  describe('getStatusCodeFromError', () => {
    it('should extract statusCode from error', () => {
      const error = new Error('Test') as Error & {statusCode: number};
      error.statusCode = 404;

      expect(getStatusCodeFromError(error)).toBe(404);
    });

    it('should extract status from response', () => {
      const error = new Error('Test') as Error & {response?: {status: number}};
      error.response = {status: 500};

      expect(getStatusCodeFromError(error)).toBe(500);
    });

    it('should default to 500 for errors without status code', () => {
      expect(getStatusCodeFromError(new Error('Test'))).toBe(500);
      expect(getStatusCodeFromError('string')).toBe(500);
    });
  });
});

