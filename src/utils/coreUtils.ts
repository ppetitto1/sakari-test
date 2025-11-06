import {Func, RealAny} from './models.js';

export function isString(val: any): val is string {
  return typeof val === 'string';
}

export function isNil(value: any) {
  return value === undefined || value === null;
}

export function isTrue(val: any, defaultVal = false) {
  if (isNil(val) || val.toString().trim() === '') {
    return defaultVal;
  }

  return val.toString().toLowerCase() === 'true';
}

export function isBlank(input: undefined | null | any | any[]): boolean {
  if (input === undefined || input === null) {
    return true;
  }

  if (Array.isArray(input)) {
    return input.length === 0;
  }

  if (isString(input)) {
    return input?.trim().length === 0;
  }

  return !input;
}

export function callQuietlySync(handler: Func<void, RealAny>): any {
  if (!handler) {
    return;
  }

  try {
    return handler();
  } catch (e: any) {
    console.warn(`Error calling quietly ${e.message}`);
    return;
  }
}

export function containsIc(input: any, search: any): boolean {
  if (!input || !search) {
    return false;
  }

  if (Array.isArray(input)) {
    return input.find((it) => containsIc(it, search)) !== undefined;
  }

  if (Array.isArray(search)) {
    return search.find((it) => containsIc(input, it)) !== undefined;
  }

  return input.toString().toLowerCase().indexOf(search.toString().toLowerCase()) >= 0;
}
