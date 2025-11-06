import {isTrue, containsIc} from './coreUtils.js';
import {PlainObjectAny} from './models.js';
import {reportError} from './traceUtils.js';

import pino from 'pino';

export interface Logger {
  info(msg: string): void;

  debug(msg: string): void;

  warn(msg: string, cause?: Error): void;

  error(msg: string, error?: Error): void;

  errorLocal(msg: string, error?: Error): void;

  setContext(context: PlainObjectAny): void;

  close(): void;
}

function initPino() {
  return pino({
    ...(isTrue(process.env.logPretty)
      ? {
          transport: {
            target: 'pino-pretty',
            options: {translateTime: isTrue(process.env.logTimeFormat), singleLine: true},
          },
        }
      : {}),
    formatters: {
      level: (label: string /*, num: number*/) => ({
        level: label,
      }),
      bindings() {
        return {};
      },
    },
    timestamp: () => `,"time":"${new Date(Date.now()).toISOString()}"`,
  });
}

export class ConsoleLogger implements Logger {
  // https://github.com/pinojs/pino/blob/master/docs/api.md#options
  private logger = initPino();

  constructor() {
    console.log('Creating Logger');
  }

  private handle(handler: any) {
    try {
      handler();
    } catch (e: any) {
      if (containsIc(e.message, 'SonicBoom destroyed')) {
        this.logger = initPino();

        try {
          handler();
        } catch (e2: any) {
          console.warn(`Error calling pino ${e2.message}`);
        }
      } else {
        console.warn(`Error calling pino ${e.message}`);
      }
    }
  }

  debug(msg: string) {
    this.handle(() => this.logger.debug(msg));
  }

  info(msg: string) {
    this.handle(() => this.logger.info(msg));
  }

  warn(msg: string, err?: Error) {
    this.handle(() => this.logger.warn({msg, err}));
  }

  errorLocal(msg: string, err?: Error) {
    this.handle(() => this.logger.error({msg, err}));
  }

  async error(msg: string, err?: Error) {
    this.errorLocal(msg, err);

    if (err) {
      await reportError(msg, err);
    }
  }

  close(): void {
    console.log('close');
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  setContext(context: PlainObjectAny): void {
    console.log(context);
  }
}
