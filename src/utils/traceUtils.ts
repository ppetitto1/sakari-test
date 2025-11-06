import {Func, RealAny} from './models.js';
import {callQuietlySync, isBlank, isTrue} from './coreUtils.js';
import {isString} from './nodeUtils.js';

import * as Sentry from '@sentry/node';
//const SentryTracing = require('@sentry/tracing');

const sentryEnabled: boolean | undefined = isTrue(process.env.sentryEnabled) && !isBlank(process.env.sentryDsn);

let initDone = false;

function initSentry() {
  if (!initDone && sentryEnabled) {
    // https://docs.sentry.io/platforms/node/performance/
    Sentry.init({
      dsn: process.env.sentryDsn,
      // We recommend adjusting this value in production, or using tracesSampler
      // for finer control
      tracesSampleRate: 1.0,
      serverName: process.env.appName,
      environment: process.env.envName,
      maxValueLength: 5120, // max length of individual field that goes in report. We want to get as much as message as possible
    });

    initDone = true;
  }
}

function isPostToSentry(/*e: Error*/) {
  // as of ow will post all
  return true;
}

export async function reportError(msg: string, err: Error /*, info?: JsObjAny*/) {
  if (!sentryEnabled || !isPostToSentry()) {
    return;
  }

  initSentry();

  try {
    if (!err) {
      (err as any) = '';
    }

    // sometimes clients post string instead of error object So we will handle that in case
    if (isString(err)) {
      (err as any) = `${msg} - ${err}`;
    } else {
      err.message = `${msg} - ${err.message}`;
    }

    Sentry.captureException(err);
  } catch (e: any) {
    console.warn(`Error posting to sentry [${e.message}]. Message [${msg}] Error [${err.message}]`);
  }
}

export async function traceTx(name: string, handler: Func<void, RealAny>) {
  if (!sentryEnabled) {
    return await handler();
  }

  initSentry();

  // const txn = Sentry.startTransaction({
  //   op: name,
  //   name,
  // });

  // Sentry.configureScope((scope: any) => {
  //   scope.setSpan(txn);
  // });

  try {
    return await handler();
  } catch (e: any) {
    Sentry.captureException(e);
    throw e;
  } finally {
    // if (txn) {
    //   callQuietlySync(() => txn.finish());
    // }
  }
}
