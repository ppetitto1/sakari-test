import {ErrorCode_InvalidRequest, Func, JsObj, PlainObjectAny, RealAny, S3UrlInfo, TZ_UTC, ValExReq} from './models.js';
import {DateTime} from 'luxon';
import {ConsoleLogger} from './logger.js';
import {promises as fsp} from 'fs';
import * as coreUtils from './coreUtils.js';

import castPath from 'lodash';
import _groupBy from 'lodash';
import toKey from 'lodash';
import _ from 'lodash';
import cryptoRandomString from 'crypto-random-string';

const logger = new ConsoleLogger();

function getFse() {
  return require('fs-extra');
}

export function replaceAll(input: string, match: string, replace: string) {
  if (!input || match === replace || input.indexOf(match) < 0) {
    return input;
  }

  return input.split(match).join(replace);
}

export function isNil(value: RealAny) {
  return coreUtils.isNil(value);
}

export function includesIc(input: string[], search: string) {
  if (isNil(input) || isNil(search)) {
    return false;
  }

  const lowerValue = search.toString().toLowerCase();
  return input.some((value) => value.toString().toLowerCase() === lowerValue);
}

export function toArray(input: RealAny) {
  if (isNil(input)) {
    return [];
  }

  if (!Array.isArray(input)) {
    return [input];
  }

  return input;
}

export function stripPrefix(input: string, prefix: string | string[]) {
  if (!input) {
    return input;
  }

  input = input.toString();
  for (const it of toArray(prefix)) {
    if (input.startsWith(it)) {
      return input.substr(input.indexOf(it) + it.length);
    }
  }

  return input;
}

export function first<T>(input: T | T[] | undefined, size = 1): T | undefined {
  if (isNil(input)) {
    return input as RealAny;
  }

  if (Array.isArray(input)) {
    return input.length > 0 ? input[0] : undefined;
  } else {
    return (input as RealAny).toString().substr(0, size);
  }
}

export function isString(val: RealAny): val is string {
  return coreUtils.isString(val);
}

export function isObject(val: RealAny) {
  const type = typeof val;
  return (type === 'function' || type === 'object') && !Array.isArray(val) && !!val;
}

export function renamePropToLowerCase(obj: PlainObjectAny, field: string) {
  if (isNil(obj) || isBlank(field)) {
    return obj;
  }

  const value = obj[field];
  delete obj[field];
  obj[field.toLowerCase()] = value;

  return obj;
}

export function convertPropsToLowerCaseDeep<T>(input: T): T {
  if (!input || !isObject(input)) {
    return input;
  }

  for (const key of Object.keys(input)) {
    const value = (input as RealAny)[key];
    renamePropToLowerCase(input, key);

    if (isObject(value)) {
      convertPropsToLowerCaseDeep(value);
    } else if (Array.isArray(value)) {
      value.forEach((item) => convertPropsToLowerCaseDeep(item));
    }
  }

  return input;
}

export function splitArray<T>(myArray: T[], chunkSize: number): T[][] {
  return toArray(myArray).reduce((all, one, ii) => {
    const ch = Math.floor(ii / chunkSize);
    all[ch] = [].concat(all[ch] || [], one);
    return all;
  }, []);
}

export function mkdirsSyncForFile(file: string) {
  const parts = file.split('/');
  mkdirsSync(parts.splice(0, parts.length - 1).join('/'));
}

export function mkdirsSync(dir: string) {
  const fs = require('fs');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {recursive: true});
  }
}

export function randomString(len: number) {
  const crypto = require('crypto');
  const id = crypto.randomBytes(len).toString('hex');
  return id.length > len ? id.substr(0, len) : id;
}

let tempDir: string | undefined;

function createTempDirSync() {
  if (!tempDir) {
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'posigen-'));
  }

  return tempDir;
}

export function generateTempFileName(suffix: string) {
  return `${new Date().getTime()}-${randomString(8)}${suffix ? '-' + suffix : ''}`;
}

export function createTempFileSync(suffix: string) {
  return `${createTempDirSync()}/${generateTempFileName(suffix)}`;
}

export function replaceAllRecursive(input: string, match: string, replace: string) {
  if (!input || match === replace || input.indexOf(match) < 0) {
    return input;
  }

  while (input.indexOf(match) >= 0) {
    input = replaceAll(input, match, replace);
  }

  return input;
}

export function cleanupFileName(fileName: string): string {
  if (!fileName) {
    return fileName;
  }

  fileName = fileName.replace(/[&/\\#,+()$~%'":*?<>{}@!;^[\]]/g, '_');
  fileName = replaceAllRecursive(fileName, '__', '_');
  fileName = replaceAll(fileName, '_.', '.');
  fileName = replaceAll(fileName, ' _', '_');
  fileName = replaceAll(fileName, '_ ', '_');
  fileName = replaceAll(fileName, '.-', '.');
  fileName = stripPrefix(fileName, ['_', '-', '.']);

  return fileName.trim();
}

export function trimFileName(fileName: string, len: number) {
  if (fileName.indexOf('.') < 0) {
    return fileName.length > len ? fileName.substr(0, len) : fileName;
  }

  const parts = cleanupFileName(fileName).split('.');
  const charsLimit = len - parts[parts.length - 1].length + 1; // +1 for . and rest is ext
  return (
    parts
      .slice(0, parts.length - 1)
      .join('.')
      .substr(0, charsLimit) +
    '.' +
    parts[parts.length - 1]
  ).trim();
}

export function getFileExtn(fileName: string) {
  const parts = fileName.split('.');
  return parts[parts.length - 1];
}

export function createError(statusCode: number, errorCode: string | undefined, message: string, rootCause?: RealAny) {
  const error: RealAny = new Error(message);
  error.statusCode = statusCode;

  if (errorCode) {
    error.errorCode = errorCode;
  }

  if (rootCause) {
    error.cause = rootCause;
    error.stack = error.stack + '\nat ' + rootCause.stack;
  }

  return error;
}

export function valEx(message: string | ValExReq, cause?: RealAny) {
  const msg = isString(message) ? message : (message as ValExReq).message;
  const errorCode = isString(message) ? ErrorCode_InvalidRequest : (message as ValExReq).errorCode;
  const causeObj = cause ? cause : (message as ValExReq).cause;
  return createError(400, errorCode || ErrorCode_InvalidRequest, msg, causeObj);
}

export function invalidReqEx(message: string, cause?: RealAny) {
  return createError(400, ErrorCode_InvalidRequest, message, cause);
}

const fieldsMap: JsObj<JsObj<RealAny>> = {};

function getFieldsMap(fields: string | string[]) {
  const key = toArray(fields).join(',');
  if (!fieldsMap[key]) {
    const map: JsObj<string> = {};

    toArray(fields).forEach((field) => {
      if (field.indexOf(':') >= 0) {
        const parts = field.split(':');
        map[parts[0]] = parts[1];
      } else {
        map[field] = field;
      }
    });

    fieldsMap[key] = map;
  }

  return fieldsMap[key];
}

export function getMissingFields(obj: JsObj<RealAny> | undefined, fields: string | string[]): string[] {
  if (!obj) {
    return toArray(fields);
  }

  if (!fields) {
    return [];
  }

  const missingFields: string[] = [];
  toArray(fields).forEach((field) => {
    if (obj[field] === undefined || obj[field] === null || obj[field] === '' || obj[field].length === 0) {
      missingFields.push(field);
    }
  });

  return missingFields;
}

export function checkFields(req: JsObj<RealAny> | undefined, fields: string | string[], reqType?: RealAny) {
  const formattedReqType = reqType || 'Request';

  // If it is an array, then validate the elements
  if (Array.isArray(req)) {
    if (req.length === 0) {
      throw valEx(`Invalid ${formattedReqType}. Input array cannot be empty.`);
    }

    req.forEach((val, i) => checkFields(val, fields, `${reqType || 'Request'} [index ${i}]`));
    return;
  }

  const fieldsMap = getFieldsMap(fields);
  const missingFields = getMissingFields(req, Object.keys(fieldsMap));

  if (missingFields && missingFields.length > 0) {
    throw createError(
      400,
      ErrorCode_InvalidRequest,
      `Invalid ${formattedReqType}. Missing required fields [${missingFields.map((field) => fieldsMap[field]).join(', ')}].`,
    );
  }

  return req;
}

export function generateId(prefix?: string, length?: number): string {
  length = length || 24;
  if (prefix) {
    prefix = prefix || '';
    return `${prefix}${cryptoRandomString({length: length - prefix.length})}`;
  } else {
    return cryptoRandomString({length});
  }
}

export function toJsonQuiet(val: RealAny) {
  try {
    return JSON.stringify(val);
  } catch (e: RealAny) {
    logger.warn(`Error while converting object to json. ${e.message}. Object: `, val);
    return undefined;
  }
}

export function convertUndefinedObjectValuesToNull(input: PlainObjectAny) {
  if (!input) {
    return input;
  }

  Object.keys(input).forEach((field) => {
    if (input[field] === undefined) {
      input[field] = null;
    }
  });

  return input;
}

export async function sleep(ms: number, msg?: string) {
  if (msg) {
    console.log(`Sleeping [${msg}] for ${ms}ms`);
  } else {
    console.log(`Sleeping for ${ms}ms`);
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface DateTimeOptions {
  timeZone?: string;
  default?: DateTime;
}

export function isNilNaN(value: RealAny) {
  //stackoverflow.com/questions/2652319/how-do-you-check-that-a-number-is-nan-in-javascript
  return value === undefined || value === null || value !== value;
}

export function isDateValid(date: RealAny): boolean {
  if (isNilNaN(date) || (!isString(date) && !isObject(date))) {
    return false;
  }

  if (isString(date)) {
    date = DateTime.fromISO(date, {zone: TZ_UTC});
  }

  return !date.invalid && (date! instanceof Date || !isNaN(date as RealAny));
}

export type DateLike = string | DateTime | Date;

export function toDateTime(date: DateLike, options: DateTimeOptions = {}): DateTime {
  if (!date) {
    throw valEx(`Input date cannot be blank`);
  }

  if (isString(date)) {
    const dt = DateTime.fromISO(date as string, {zone: options.timeZone || TZ_UTC});
    if (!isDateValid(dt)) {
      throw valEx(`Couldn't parse date string [${date}]`);
    }

    return dt;
  }

  if (date instanceof DateTime) {
    return date;
  }

  return DateTime.fromJSDate(date as Date, {zone: TZ_UTC});
}

export function addDays(date: DateLike, days: number): DateTime {
  return toDateTime(date).plus({days});
}

export function addMinutes(date: DateLike, minutes: number): DateTime {
  return toDateTime(date).plus({minutes});
}

export function toIso(input?: DateLike | Date): string {
  if (!input) {
    input = new Date();
  }

  // Input already in iso format
  if (isString(input) && input.length === 20 && input.endsWith('Z')) {
    return input;
  }

  if (input instanceof Date) {
    return input.toISOString().split('.')[0] + 'Z';
  }

  return toDateTime(input).setZone(TZ_UTC).toFormat("yyyy-LL-dd'T'HH:mm:ss'Z'");
}

export function isTrue(val: RealAny, defaultVal = false) {
  return coreUtils.isTrue(val, defaultVal);
}

export function toBoolean(value: RealAny, defaultVal?: boolean): boolean {
  if (isNil(value)) {
    return (isNil(defaultVal) ? false : defaultVal) as boolean;
  }

  value = value.toString().trim().toLowerCase();
  return !(value === '' || value === 'false' || value === '0' || value === 'no');
}

export function equalIc(value1: string | undefined, value2: string | undefined): boolean {
  if (isNil(value1) && isNil(value2)) {
    return true;
  }

  if (isNil(value1) || isNil(value2)) {
    return false;
  }

  return String(value1).toLowerCase() === String(value2).toLowerCase();
}

export function convertToType(value: RealAny, type: string | undefined) {
  if (Array.isArray(value) || isObject(value) || !type) {
    return value;
  }

  if (isNil(value)) {
    return equalIc(type, 'boolean') ? toBoolean(value) : value;
  }

  switch (type.toLowerCase()) {
    case 'string':
      return value.toString();
    case 'float':
    case 'number':
      return parseFloat(value);
    case 'int':
      return parseInt(value, 10);
    case 'boolean':
      return toBoolean(value);
    default:
      throw new Error(`Unrecognized type ${type} while converting input ${value}`);
  }
}

interface CopyFieldsOptions {
  copyNonExistingFields?: boolean;
  emptyFieldsCopyAll?: boolean;
  copyUndefinedValuesAsNull?: boolean;
  ignoreUndefinedValues?: boolean;
}

// export function copyFields(
//   fromObj: JsObj<RealAny>,
//   toObj: JsObj<RealAny>,
//   fields?: string[] | undefined,
//   optionsIn: CopyFieldsOptions = {},
// ): PlainObjectAny {
//   toObj = toObj || {};

//   if (!fromObj) {
//     return toObj;
//   }

//   const options = Object.assign({}, optionsIn);

//   // This initializes options which are default true.
//   if (isNil(options.copyNonExistingFields)) {
//     options.copyNonExistingFields = false;
//   }

//   if (!fields || fields.length === 0) {
//     if (options.emptyFieldsCopyAll) {
//       fields = Object.keys(fromObj);
//     } else {
//       return toObj;
//     }
//   }

//   const fromFields = getNestedFields(fromObj);

//   for (const prop of fields) {
//     // field could be one of these formats
//     //
//     // serialNumber
//     // serialNumber:vendorSerialNumber
//     // serialNumber:vendorSerialNumber:string
//     // serialNumber::string

//     const parts = prop.split(':');
//     const type = parts.length > 2 ? parts[2] : undefined;
//     const fromField = parts[0];

//     if (!fromFields.includes(fromField) && !isTrue(options.copyNonExistingFields)) {
//       continue;
//     }

//     let fromValue = convertToType(getValueIc(fromObj, fromField), type);

//     if (options.copyUndefinedValuesAsNull && fromValue === undefined) {
//       fromValue = null;
//     }

//     // If they requested to ignore undefined, then will filter out such fields copy
//     if (fromValue || !isTrue(options.ignoreUndefinedValues)) {
//       const key = (parts.length > 1 ? parts[1] : fromField) || fromField;
//       toObj[key] = fromValue;
//     }
//   }

//   return toObj;
// }

export function toInClauseString(values: RealAny[]) {
  return values.map((val: RealAny) => `'${val}'`).join(',');
}

export function trim(value: RealAny) {
  return value && isString(value) ? value.trim() : value;
}

export function durationHours(d1: DateLike, d2: DateLike): number {
  return toDateTime(d1).diff(toDateTime(d2), 'hours').hours;
}

export function durationDays(d1: DateLike, d2: DateLike): number {
  return toDateTime(d1).diff(toDateTime(d2), 'days').days;
}

export function durationMins(d1: DateLike, d2: DateLike): number {
  return toDateTime(d1).diff(toDateTime(d2), 'minutes').minutes;
}

export function compareDate(d1: DateLike, d2: DateLike) {
  return toDateTime(d1).toMillis() - toDateTime(d2).toMillis();
}

export function isSameOrAfter(d1: DateLike, d2: DateLike) {
  return toDateTime(d1).toMillis() >= toDateTime(d2).toMillis();
}

export function isSameOrBefore(d1: DateLike, d2: DateLike) {
  return toDateTime(d1).toMillis() <= toDateTime(d2).toMillis();
}

export function isBefore(d1: DateLike, d2: DateLike) {
  return toDateTime(d1).toMillis() < toDateTime(d2).toMillis();
}

export function containsIc(input: RealAny, search: RealAny): boolean {
  return coreUtils.containsIc(input, search);
}

export function isChanged(fromVal: RealAny, toVal: RealAny) {
  if (isNil(fromVal) && isNil(toVal)) {
    return false;
  }

  if (isNil(fromVal) || isNil(toVal)) {
    return true;
  }

  return isString(fromVal) ? fromVal.toString().trim() !== toVal.toString().trim() : fromVal !== toVal;
}

export function isObjectChanged(fromObj: PlainObjectAny, toObj: PlainObjectAny, fields: string[]) {
  return getObjectChangedFields(fromObj, toObj, fields).length > 0;
}

export function getObjectChangedFields(fromObj: PlainObjectAny, toObj: PlainObjectAny, fields: string[]) {
  return fields.filter((field: RealAny) => {
    const parts = field.split(':');
    const fromVal = fromObj[parts[0]];
    const toVal = toObj[parts.length > 1 ? parts[1] : parts[0]];
    return isChanged(fromVal, toVal);
  });
}

export function abbreviate(value: string | undefined, length: number) {
  if (!value || value.length <= length) {
    return value;
  }

  return `${value.substr(0, length - 3)}...`;
}

export function arrayToObject(array: RealAny[], keyName: string | Func<RealAny, string>, valueName?: string) {
  if (!array) {
    return {};
  }

  return Object.assign(
    {},
    ...array.map((item) => {
      const key = isString(keyName) ? item[keyName] : keyName(item);
      return {[key]: valueName ? item[valueName] : item};
    }),
  );
}

export function getExponentialDelay(attempts: number, startDelay?: number) {
  if (!attempts || attempts <= 1) {
    return 0;
  }

  return 2 ** (attempts - 2) * (startDelay || 1);
}

// https://gist.github.com/mscalora/f36bebe77edd85f2a4524272ca0dd273
// export function getValueIc(object: RealAny, path: string, defaultValue?: RealAny) {
//   let value = defaultValue;

//   if (isNil(path)) {
//     return defaultValue;
//   }

//   // sometimes user can specify number in that case, we convert into string
//   path = path + '';

//   if (!isNil(object) && !isBlank(path)) {
//     path = path.trim ? path.trim() : path;

//     // eslint-disable-next-line no-prototype-builtins
//     if (object.hasOwnProperty(path)) {
//       value = object[path];
//     } else {
//       const paths = castPath(path, object);
//       const {length} = paths;
//       let index = 0;

//       let iterator = object;
//       while (iterator !== undefined && index < length) {
//         const key = toKey(paths[index]).toLowerCase();
//         iterator = findLowercaseKey(iterator, key);
//         index += 1;
//       }

//       value = index && index === length && iterator !== undefined ? iterator : defaultValue;
//     }
//   }

//   return value;
// }

function findLowercaseKey(value: JsObj<RealAny>, key: string) {
  if (!value || !key) {
    return undefined;
  }

  // eslint-disable-next-line no-prototype-builtins
  if (value.hasOwnProperty(key)) {
    return value[key];
  }

  return Object.keys(value).reduce((a, k) => {
    if (a !== undefined) {
      return a;
    }
    if (_.toLower(k) === key) {
      return value[k];
    }
  }, undefined);
}

export function isBlank(input: undefined | null | RealAny | RealAny[]): boolean {
  return coreUtils.isBlank(input);
}

export function getNestedFields(obj: JsObj<RealAny>): string[] {
  return getNestedFieldsInternal('', obj);
}

function getNestedFieldsInternal(prefix: string, obj: JsObj<RealAny>): string[] {
  if (!obj || !isObject(obj)) {
    return [];
  }

  const fields: string[] = [];
  for (const field of Object.keys(obj)) {
    const value = obj[field];
    const newField = prefix ? `${prefix}.${field}` : field;
    if (value && isObject(value)) {
      fields.push(...getNestedFieldsInternal(newField, value));
    } else {
      fields.push(newField);
    }
  }

  return fields;
}

export function toSoqlInClauseString(values: RealAny[]) {
  return toSoqlInClause(values.map((value) => toSoqlString(value)));
}

export function toSoqlInClause(values: RealAny[]) {
  if (!values || values.length === 0) {
    return 'null';
  }

  return `${values.join(',')}`;
}

export function toSoqlString(value: string): string {
  return "'" + replaceAll(value, `'`, `\\'`) + "'";
}

// export function groupBy<T>(array: T[], keyProvider: Func<T, string>): JsObj<T[]> {
//   return _groupBy(array, keyProvider);
// }

export function splitS3Url(url: string): S3UrlInfo {
  const parts = replaceAll(stripPrefix(stripPrefix(url, 's3://'), '/'), '//', '/').split('/');
  return {
    bucket: parts[0],
    key: parts.slice(1).join('/'),
    folder: '/' + (parts.length === 1 ? parts.join('/') : parts.slice(0, parts.length - 1).join('/')),
    fileName: parts.length > 1 ? parts[parts.length - 1] : '',
  };
}

export function getAwsRegion() {
  return process.env.AWS_REGION || process.env.awsRegion || 'us-east-2';
}

export function getFileNameFromPath(path: string) {
  if (!path) {
    return path;
  }

  const parts = path.split('/');
  return parts[parts.length - 1];
}

export function mkDirsSync(dir: string) {
  getFse().ensureDirSync(dir);
}

export function mkDirsForFile(file: string) {
  const parts = file.split('/');
  mkDirsSync(parts.splice(0, parts.length - 1).join('/'));
}

export async function writeBufferToFile(file: string, content: Buffer): Promise<string> {
  await mkDirsForFile(file);
  await fsp.writeFile(file, content);
  return file;
}

export async function readFileAsBuffer(file: string): Promise<Buffer> {
  return await fsp.readFile(file);
}

export function getMimeType(fileName: string) {
  return require('mime').lookup(fileName) || 'application/octet-stream';
}

const extraMimeTypes: JsObj<string[]> = {
  'text/javascript': ['js'],
  'application/x-javascript': ['js'],
  'application/x-zip-compressed': ['zip'],
  'text/x-haml': ['haml'],
  'image/x-png': ['png'],
  'text/xml': ['xml'],
};

export function getMimeTypeExtn(mimeType: string) {
  let extn = require('mime').extension(mimeType) || 'bin';
  if (extn === 'bin') {
    extn = extraMimeTypes[mimeType] ? extraMimeTypes[mimeType][0] : extn;
  }
  return extn;
}

export function encodeFormBody(req: JsObj<RealAny>): string {
  if (!req) {
    return '';
  }

  const bodyParts: string[] = [];

  for (const property of Object.getOwnPropertyNames(req)) {
    bodyParts.push(`${encodeURIComponent(property)}=${encodeURIComponent(req[property])}`);
  }

  return bodyParts.join('&');
}

export function getEnv(envName: string, defaultVal?: string): string {
  const val = getEnvOrNil(envName, defaultVal);
  if (isNil(val)) {
    throw valEx(`Missing env var [${envName}]`);
  }

  return val!;
}

export function getEnvOrNil(envName: string, defaultVal?: string) {
  let val = process.env[envName];
  if (isNil(val)) {
    val = defaultVal;
  }
  return val;
}

export function isBoolean(val: RealAny): val is boolean {
  return typeof val === 'boolean';
}

export function isNumber(val: RealAny): val is number {
  return typeof val === 'number' && !isNaN(val);
}

export function isFunction(val?: RealAny): val is (input: RealAny) => RealAny {
  return !val ? false : val && {}.toString.call(val) === '[object Function]';
}

export function getSafe<T>(value: T | T[] | undefined | null, path: string | string[] | Func<RealAny, RealAny> | undefined, defaultValue?: RealAny) {
  if (isNil(value)) {
    return undefined;
  }

  if (isFunction(path)) {
    return path(value);
  }

  if (isBlank(path)) {
    return value;
  }

  const strPath = path as string;
  if ((value as RealAny)[strPath]) {
    return (value as RealAny)[strPath];
  }

  return String(path)
    .split('.')
    .reduce((acc: RealAny, v) => {
      try {
        acc = acc[v] !== undefined && acc[v] !== null ? acc[v] : defaultValue;
      } catch (e: RealAny) {
        return defaultValue;
      }
      return acc;
    }, value);
}

export function sortIc<T>(items: T[], by?: string | Func<T, string>): T[] {
  if (items && items.length > 1) {
    items.sort((a, b) => compareIc(a, b, by));
  }

  return items;
}

export function compareIc(a: RealAny, b: RealAny, by?: string | Func<RealAny, string>) {
  const vala = (!by || isString(a) ? a : getSafe(a, by)) || '';
  const valb = (!by || isString(b) ? b : getSafe(b, by)) || '';

  if (isNumber(vala) && isNumber(valb)) {
    return vala - valb;
  }

  return vala.toString().toLowerCase().localeCompare(valb.toString().toLowerCase());
}
