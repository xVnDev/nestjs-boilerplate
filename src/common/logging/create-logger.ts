import { hostname } from 'node:os';
import pino, { type Logger } from 'pino';
import type {
  AppConfig,
  LoggingConfig,
  LogSinkName,
} from '../../config/index.js';
import { FanoutLogStream } from './fanout-log-stream.js';
import type { LogSink } from './log-sink.js';
import { FileLogSink } from './sinks/file-log-sink.js';
import { SearchLogSink, type FetchLike } from './sinks/search-log-sink.js';
import { StdoutLogSink } from './sinks/stdout-log-sink.js';

export interface CreatedLogger {
  logger: Logger;
  close(): Promise<void>;
}

export interface CreateLoggerOptions {
  fetch?: FetchLike;
}

/**
 * Builds the Pino logger and fans its JSON lines out to every configured sink.
 * Search sinks use the bulk API shared by Elasticsearch and OpenSearch.
 */
export function createLogger(
  config: LoggingConfig,
  app: Pick<AppConfig, 'name' | 'env'>,
  options: CreateLoggerOptions = {},
): CreatedLogger {
  const factories: Record<LogSinkName, () => LogSink> = {
    stdout: () => new StdoutLogSink(),
    file: () => new FileLogSink(config.file.path),
    search: () => new SearchLogSink(config.search, options.fetch),
  };

  const stream = new FanoutLogStream(
    config.sinks.map((sink) => factories[sink]()),
  );

  const logger = pino(
    {
      level: config.level,
      base: {
        service: app.name,
        env: app.env,
        pid: process.pid,
        hostname: hostname(),
      },
      timestamp: pino.stdTimeFunctions.isoTime,
      messageKey: 'message',
      formatters: {
        level: (label) => ({ level: label }),
      },
      serializers: {
        err: pino.stdSerializers.err,
      },
    },
    stream,
  );

  return {
    logger,
    close: () => stream.close(),
  };
}
