export const ErrorCode_InvalidRequest = 'InvalidRequest';
export const ErrorCode_InvalidSession = 'InvalidSession';
export const ErrorCode_InternalServerError = 'InternalServerError';
export const ErrorCode_NotFound = 'NotFound';
export const ErrorCode_Forbidden = 'Forbidden';

export type TempAny = any;
export type RealAny = any;

export const TZ_UTC = 'Etc/UTC';

export interface PlainObject<V> {
  [key: string]: V;
}

export interface PlainObjectAny {
  [key: string]: RealAny;
}

export interface JsObj<V> {
  [key: string]: V;
}

export interface JsObjAny {
  [key: string]: RealAny;
}

export type ParseType = 'json' | 'text' | 'binary' | 'stream';

export interface HttpClientOptions {
  baseUrl?: string;
  timeout?: number;
  headers?: PlainObjectAny;
  retry?: boolean;
  retryAttempts?: number;
  retryCheck?: (req: HttpRequest, resp: HttpResponse) => boolean;
  saveResponseAs?: ParseType;
}

export interface HttpRequest {
  name?: string;
  method?: string;
  url: string;
  query?: PlainObjectAny;
  headers?: PlainObjectAny;
  timeout?: number;
  retry?: boolean;
  retryAttempts?: number;
  body?: RealAny;
  parseResponseAs?: ParseType;
  saveResponseAs?: string;
}

export interface HttpResponse {
  statusCode: number;
  headers: PlainObjectAny;
  body: RealAny;
  duration: number;
}

export interface Runner {
  (): any;
}

export interface Consumer<T> {
  (input: T): any;
}

export interface Supplier<T> {
  (): T;
}

export interface ValExReq {
  message: string;
  errorCode?: string;
  cause?: Error;
}

export interface LoggerOptions {
  name?: string;
  level?: string;
}

export interface LogEntry {
  timestamp: string;
  level: string;
  args: any[];
}

export interface Func<I, O> {
  (input: I): O;
}

export interface S3UrlInfo {
  bucket: string;
  key: string;
  folder: string;
  fileName: string;
}

/**
 * Standardized error response format
 */
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
  };
}
