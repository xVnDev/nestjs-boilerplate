import { format } from 'node:util';
import {
  Injectable,
  type LoggerService,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Logger } from 'pino';
import type { AppConfig, LoggingConfig } from '../../config/index.js';
import { createLogger } from './create-logger.js';

type PinoLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !(value instanceof Error);

const isStack = (value: string): boolean => /\n\s+at\s/.test(value);

interface LogArguments {
  context?: string;
  stack?: string;
  params: Record<string, unknown>;
}

function splitArguments(optionalParams: readonly unknown[]): LogArguments {
  const remaining = [...optionalParams];

  let context: string | undefined;
  const last = remaining.at(-1);
  if (typeof last === 'string' && !isStack(last)) {
    context = last;
    remaining.pop();
  }

  let stack: string | undefined;
  const first = remaining[0];
  if (typeof first === 'string' && isStack(first)) {
    stack = first;
    remaining.shift();
  }

  return {
    context,
    stack,
    params: Object.assign({}, ...remaining.filter(isPlainObject)),
  };
}

/**
 * The logger Nest writes through. Every entry is serialized once by Pino and
 * sent to the configured sinks: stdout, a JSON-lines file, and/or the bulk API
 * of Elasticsearch or OpenSearch.
 */
@Injectable()
export class AppLogger implements LoggerService, OnApplicationShutdown {
  private readonly logger: Logger;
  private readonly closeLogger: () => Promise<void>;

  constructor(config: ConfigService) {
    const logging = config.getOrThrow<LoggingConfig>('logging');
    const app = config.getOrThrow<AppConfig>('app');
    const created = createLogger(logging, { name: app.name, env: app.env });

    this.logger = created.logger;
    this.closeLogger = () => created.close();
  }

  log(message: any, ...optionalParams: any[]): void {
    this.write('info', message, optionalParams);
  }

  fatal(message: any, ...optionalParams: any[]): void {
    this.write('fatal', message, optionalParams);
  }

  error(message: any, ...optionalParams: any[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: any, ...optionalParams: any[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: any, ...optionalParams: any[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: any, ...optionalParams: any[]): void {
    this.write('trace', message, optionalParams);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.closeLogger();
  }

  private write(
    level: PinoLevel,
    message: unknown,
    optionalParams: readonly unknown[],
  ): void {
    if (!this.logger.isLevelEnabled(level)) return;

    const resolved = typeof message === 'function' ? message() : message;
    const { context, stack, params } = splitArguments(optionalParams);
    const fields: Record<string, unknown> = {};

    if (context !== undefined) fields.context = context;
    if (Object.keys(params).length > 0) fields.params = params;
    if (stack !== undefined) fields.stack = stack;

    if (resolved instanceof Error) {
      fields.err = resolved;
      this.call(level, fields, resolved.message);
      return;
    }

    this.call(
      level,
      fields,
      typeof resolved === 'string' ? resolved : format(resolved),
    );
  }

  private call(
    level: PinoLevel,
    fields: Record<string, unknown>,
    message: string,
  ): void {
    const log = this.logger[level] as (
      fields: Record<string, unknown>,
      message: string,
    ) => void;
    log.call(this.logger, fields, message);
  }
}
