import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export const logLevels = [
  'trace',
  'debug',
  'info',
  'warn',
  'error',
  'fatal',
] as const;

export type LoggingLevel = (typeof logLevels)[number];

export const logSinks = ['stdout', 'file', 'search'] as const;

export type LogSinkName = (typeof logSinks)[number];

export interface LoggingConfig {
  level: LoggingLevel;
  sinks: LogSinkName[];
  file: {
    path: string;
  };
  search: {
    node: string;
    index: string;
    username?: string;
    password?: string;
    apiKey?: string;
    flushBytes: number;
    flushIntervalMs: number;
    maxBufferBytes: number;
  };
}

const parseList = (value: string | undefined): string[] =>
  (value ?? 'stdout')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

export const loggingConfig = registerAs('logging', (): LoggingConfig => ({
  level: z.enum(logLevels).default('info').parse(process.env.LOG_LEVEL),
  sinks: z
    .array(z.enum(logSinks))
    .min(1)
    .parse(parseList(process.env.LOG_SINKS)),
  file: {
    path: process.env.LOG_FILE_PATH ?? 'logs/app.log',
  },
  search: {
    node: z
      .string()
      .url()
      .default('http://localhost:9200')
      .parse(process.env.LOG_SEARCH_NODE)
      .replace(/\/+$/, ''),
    index: process.env.LOG_SEARCH_INDEX ?? 'app-logs',
    username: process.env.LOG_SEARCH_USERNAME || undefined,
    password: process.env.LOG_SEARCH_PASSWORD || undefined,
    apiKey: process.env.LOG_SEARCH_API_KEY || undefined,
    flushBytes: z.coerce
      .number()
      .int()
      .positive()
      .default(1000)
      .parse(process.env.LOG_SEARCH_FLUSH_BYTES),
    flushIntervalMs: z.coerce
      .number()
      .int()
      .positive()
      .default(5000)
      .parse(process.env.LOG_SEARCH_FLUSH_INTERVAL_MS),
    maxBufferBytes: z.coerce
      .number()
      .int()
      .positive()
      .default(5_000_000)
      .parse(process.env.LOG_SEARCH_MAX_BUFFER_BYTES),
  },
}));
