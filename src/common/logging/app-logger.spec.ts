import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import type { LoggingConfig } from '../../config/index.js';
import { AppLogger } from './app-logger.js';

const configFor = (
  path: string,
  level: LoggingConfig['level'] = 'trace',
): LoggingConfig => ({
  level,
  sinks: ['file'],
  file: { path },
  search: {
    node: 'http://search.test:9200',
    index: 'app-logs',
    flushBytes: 1000,
    flushIntervalMs: 60_000,
    maxBufferBytes: 1_000_000,
  },
});

const configService = (logging: LoggingConfig): ConfigService =>
  ({
    getOrThrow: (key: string) =>
      key === 'logging' ? logging : { name: 'acme', env: 'test' },
  }) as unknown as ConfigService;

describe('AppLogger', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'nestjs-app-logger-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('writes every Nest level and keeps the context and params', async () => {
    const path = join(directory, 'app.log');
    const logger = new AppLogger(configService(configFor(path)));
    const stack = 'Error: boom\n    at run (/app/test.ts:1:1)';

    logger.log('hello', { userId: 1 }, 'UserService');
    logger.debug(() => 'lazy', 'UserService');
    logger.verbose('verbose', 'UserService');
    logger.warn('warn', 'UserService');
    logger.error('failed', stack);
    logger.error(new Error('boom'), 'ExceptionsHandler');
    logger.fatal({ reason: 'shutdown' }, 'UserService');
    logger.log('array', [1, 2], 'UserService');
    await logger.onApplicationShutdown();

    const records = (await readFile(path, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    expect(records).toHaveLength(8);
    expect(records[0]).toMatchObject({
      level: 'info',
      message: 'hello',
      context: 'UserService',
      params: { userId: 1 },
      service: 'acme',
      env: 'test',
    });
    expect(records[1]).toMatchObject({ level: 'debug', message: 'lazy' });
    expect(records[2]).toMatchObject({ level: 'trace', message: 'verbose' });
    expect(records[3]).toMatchObject({ level: 'warn', message: 'warn' });
    expect(records[4]).toMatchObject({ level: 'error', stack });
    expect(records[5]).toMatchObject({
      level: 'error',
      message: 'boom',
      err: { message: 'boom' },
      context: 'ExceptionsHandler',
    });
    expect(records[6]).toMatchObject({
      level: 'fatal',
      message: "{ reason: 'shutdown' }",
      context: 'UserService',
    });
    expect(records[7]).toMatchObject({
      level: 'info',
      message: 'array',
      context: 'UserService',
    });
    expect(records[7].params).toBeUndefined();
  });

  it('skips records below the configured level', async () => {
    const path = join(directory, 'app.log');
    const logger = new AppLogger(configService(configFor(path, 'error')));

    logger.log('hidden');
    logger.error('kept');
    await logger.onApplicationShutdown();

    const records = (await readFile(path, 'utf8')).trim().split('\n');
    expect(records).toHaveLength(1);
    expect(JSON.parse(records[0])).toMatchObject({
      level: 'error',
      message: 'kept',
    });
  });
});
