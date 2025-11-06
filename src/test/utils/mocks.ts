import {HttpClient} from '../../utils/httpClient.js';
import {Logger} from '../../utils/logger.js';
import {HttpRequest, HttpResponse} from '../../utils/models.js';

/**
 * Mock HttpClient for testing
 */
export class MockHttpClient extends HttpClient {
  private mockResponses: Map<string, HttpResponse> = new Map();
  private mockErrors: Map<string, Error> = new Map();
  private requestLog: HttpRequest[] = [];

  constructor(logger?: Logger) {
    super({}, logger);
  }

  /**
   * Set a mock response for a URL pattern
   */
  setMockResponse(url: string, response: HttpResponse): void {
    this.mockResponses.set(url, response);
  }

  /**
   * Set a mock error for a URL pattern
   */
  setMockError(url: string, error: Error): void {
    this.mockErrors.set(error.name || 'Error', error);
    this.mockErrors.set(url, error);
  }

  /**
   * Get request log
   */
  getRequestLog(): HttpRequest[] {
    return this.requestLog;
  }

  /**
   * Clear request log
   */
  clearRequestLog(): void {
    this.requestLog = [];
  }

  /**
   * Override get method to return mock responses
   */
  async get(req: HttpRequest): Promise<HttpResponse> {
    this.requestLog.push(req);

    // Check for mock error
    const error = this.mockErrors.get(req.url || '');
    if (error) {
      throw error;
    }

    // Check for mock response
    const response = this.mockResponses.get(req.url || '');
    if (response) {
      return response;
    }

    // Default: return empty response
    return {
      statusCode: 200,
      headers: {},
      body: {},
      duration: 0,
    };
  }

  /**
   * Reset all mocks
   */
  reset(): void {
    this.mockResponses.clear();
    this.mockErrors.clear();
    this.requestLog = [];
  }
}

/**
 * Mock Logger for testing
 */
export class MockLogger implements Logger {
  public logs: Array<{level: string; message: string; error?: Error}> = [];

  info(msg: string): void {
    this.logs.push({level: 'info', message: msg});
  }

  debug(msg: string): void {
    this.logs.push({level: 'debug', message: msg});
  }

  warn(msg: string, err?: Error): void {
    this.logs.push({level: 'warn', message: msg, error: err});
  }

  error(msg: string, err?: Error): void {
    this.logs.push({level: 'error', message: msg, error: err});
  }

  errorLocal(msg: string, err?: Error): void {
    this.logs.push({level: 'error', message: msg, error: err});
  }

  setContext(context: any): void {
    // No-op for testing
  }

  close(): void {
    // No-op for testing
  }

  /**
   * Get logs by level
   */
  getLogs(level?: string): Array<{level: string; message: string; error?: Error}> {
    if (level) {
      return this.logs.filter((log) => log.level === level);
    }
    return this.logs;
  }

  /**
   * Clear all logs
   */
  clear(): void {
    this.logs = [];
  }
}

/**
 * Create a mock HTTP error with status code
 */
export function createMockHttpError(statusCode: number, message: string): Error & {statusCode: number; response?: {status: number; body?: any}} {
  const error = new Error(message) as Error & {statusCode: number; response?: {status: number; body?: any}};
  error.statusCode = statusCode;
  error.response = {status: statusCode};
  return error;
}
