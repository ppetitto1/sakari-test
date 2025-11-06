import {HttpClientOptions, HttpRequest, HttpResponse, ParseType, PlainObjectAny, RealAny} from './models.js';
import {createTempFileSync, first, includesIc, isString, replaceAll} from './nodeUtils.js';
import {Logger} from './logger.js';

import fetch from 'node-fetch';

const DEFAULT_TIMEOUT = 30 * 60 * 1000;
const DEFAULT_RETRY_DELAY_MS = 1000; // Base delay for exponential backoff

function isContentTypeTextBased(resp: any) {
  const contentType = resp.headers['content-type'] || resp.headers['Content-Type'];
  if (!contentType) {
    return false;
  }

  return includesIc(['application/xml', 'application/json', 'text/plain', 'text/html'], contentType);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
async function handleError(req: HttpRequest, httpResp: any, parse: ParseType) {
  const errorBody = await httpResp.text();
  const err = new Error(
    `Unsuccessful http response [${httpResp.status}] for [url=${req.method} ${req.url}, headers=${JSON.stringify(
      httpResp.headers,
    )}, body=${errorBody}]`,
  ) as RealAny;
  err.request = req;
  err.response = {
    body: errorBody,
    status: httpResp.status,
  };

  return err;
}

export class HttpClient {
  private options: HttpClientOptions;
  private logger?: Logger;

  constructor(options?: HttpClientOptions, logger?: Logger) {
    this.options = options || {};
    this.logger = logger;
  }

  async get(req: HttpRequest): Promise<HttpResponse> {
    return this.execute('GET', req);
  }

  async post(req: HttpRequest): Promise<HttpResponse> {
    return this.execute('POST', req);
  }

  async patch(req: HttpRequest): Promise<HttpResponse> {
    return this.execute('PATCH', req);
  }

  async put(req: HttpRequest): Promise<HttpResponse> {
    return this.execute('PUT', req);
  }

  async delete(req: HttpRequest): Promise<HttpResponse> {
    return this.execute('DELETE', req);
  }

  async send(req: HttpRequest): Promise<HttpResponse> {
    return this.execute(req.method || 'GET', req);
  }

  private getFinalUrl(url: string, query: PlainObjectAny = {}) {
    url = url || '';

    // Build query string
    let queryStr = '';
    if (query) {
      const queryParts: string[] = [];
      for (const key of Object.keys(query)) {
        queryParts.push(`${key}=${replaceAll(encodeURIComponent(query[key]), '%20', '+')}`);
      }

      queryStr = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    }

    // If URL is absolute, append query string directly
    if (url.startsWith('http')) {
      return `${url}${queryStr}`;
    }

    // For relative URLs, use baseUrl
    return `${this.options.baseUrl || ''}${url}${queryStr}`;
  }

  private async parseBody(req: HttpRequest, resp: any, parse: ParseType) {
    if (parse === 'json') {
      const text = await resp.text();
      if (text === '') {
        return {};
      }

      try {
        return JSON.parse(text);
      } catch (error: RealAny) {
        // If response is binary, we cannot include that in the message but textual format, will do.
        if (isContentTypeTextBased(resp)) {
          throw new Error(
            `Could not convert http response to json for request [${req.method} ${req.url}]. Error [${error.message}]. Response: [${first(
              text,
              10000,
            )}]`,
          );
        } else {
          throw new Error(
            `Could not convert http response to json for request [${req.method} ${req.url}]. Error [${error.message}]. Response: [${text.length} bytes]`,
          );
        }
      }
    } else if (parse === 'text') {
      return await resp.text();
    } else if (parse === 'binary') {
      return await resp.buffer();
    } else if (parse === 'stream') {
      if (req.saveResponseAs === 'stream') {
        return resp.body as NodeJS.ReadableStream;
      }
      const file = req.saveResponseAs || createTempFileSync('body.bin');
      const fs = require('fs');
      const outStream = fs.createWriteStream(file);
      const pipeStream = resp.body.pipe(outStream);
      return new Promise((resolve, reject) => {
        pipeStream.on('close', () => resolve(file));
        pipeStream.on('error', (e: Error) => reject(new Error(`Error downloading binary from [${req.url}]. ${e.message}`)));
      });
    } else {
      throw new Error(`ParseType [${parse}] is not supported for request [${req.method} ${req.url}]`);
    }
  }

  private async execute(methodIn: string, reqIn: HttpRequest): Promise<HttpResponse> {
    const startTime = Date.now();
    const options = this.options;
    const req: HttpRequest = {...reqIn};
    req.method = (req.method || methodIn || 'GET').toLowerCase();
    req.url = this.getFinalUrl(req.url, req.query);
    const timeout = req.timeout || options.timeout || DEFAULT_TIMEOUT;
    const headers = Object.assign({}, options.headers || {}, req.headers || {});
    const parse = req.parseResponseAs || options.saveResponseAs || 'json';

    const httpReq: RealAny = {
      method: req.method,
      headers,
      timeout,
    };

    if (req.body) {
      httpReq.body = isString(req.body) ? req.body : JSON.stringify(req.body);
      req.body;
    }

    // Determine retry attempts: request-level > options-level > default (1)
    const maxRetries = req.retryAttempts ?? this.options.retryAttempts ?? 1;
    const shouldRetry = req.retry ?? this.options.retry ?? true;

    const resp: RealAny = await this.executeWithRetry(req.url, httpReq, req, maxRetries, shouldRetry);

    if (!resp.ok) {
      throw await handleError(req, resp, parse);
    }

    const duration = Date.now() - startTime;

    // Log performance for external API calls
    if (this.logger) {
      this.logger.debug(`HTTP ${req.method.toUpperCase()} ${req.url} - ${resp.status} - ${duration}ms`);
    }

    return {
      statusCode: resp.status,
      headers: resp.headers.raw(),
      body: await this.parseBody(req, resp, parse),
      duration,
    };
  }

  /**
   * Executes HTTP request with retry logic for 5xx errors
   * @param url - The URL to fetch
   * @param httpReq - The fetch request options
   * @param originalReq - The original HttpRequest for logging
   * @param maxRetries - Maximum number of retry attempts
   * @param shouldRetry - Whether retries are enabled
   * @returns The fetch response
   */
  private async executeWithRetry(
    url: string,
    httpReq: RealAny,
    originalReq: HttpRequest,
    maxRetries: number,
    shouldRetry: boolean,
  ): Promise<RealAny> {
    let attempt = 0;
    let lastError: Error | null = null;

    while (attempt <= maxRetries) {
      try {
        const resp = await fetch(url, httpReq);

        // If successful or non-5xx error, return immediately (no retry)
        if (resp.ok || resp.status < 500) {
          return resp;
        }

        // 5xx error - check if we should retry
        if (resp.status >= 500 && shouldRetry && attempt < maxRetries) {
          attempt++;
          const delay = DEFAULT_RETRY_DELAY_MS * Math.pow(2, attempt - 1); // Exponential backoff

          if (this.logger) {
            this.logger.warn(
              `HTTP 5xx error [${resp.status}] for ${originalReq.method} ${url}. Retrying (attempt ${attempt}/${maxRetries}) after ${delay}ms`,
            );
          }

          // Wait before retrying
          await this.sleep(delay);
          continue;
        }

        // No retry or max retries reached - return the error response
        return resp;
      } catch (error: RealAny) {
        lastError = error;

        // Network/timeout errors - retry if enabled and attempts remaining
        if (shouldRetry && attempt < maxRetries) {
          attempt++;
          const delay = DEFAULT_RETRY_DELAY_MS * Math.pow(2, attempt - 1);

          if (this.logger) {
            this.logger.warn(
              `Network error for ${originalReq.method} ${url}: ${error.message}. Retrying (attempt ${attempt}/${maxRetries}) after ${delay}ms`,
              error,
            );
          }

          await this.sleep(delay);
          continue;
        }

        // No retry or max retries reached - throw the error
        throw error;
      }
    }

    // This should never be reached, but TypeScript needs it
    if (lastError) {
      throw lastError;
    }

    throw new Error(`Failed to execute request after ${maxRetries} retries`);
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
