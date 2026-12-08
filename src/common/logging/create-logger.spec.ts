import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LoggingConfig } from '../../config/index.js';
import { createLogger } from './create-logger.js';

describe('createLogger', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'nestjs-logger-'));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(directory, { recursive: true, force: true });
  });

  it('writes Pino JSON to every configured sink', async () => {
    const path = join(directory, 'app.log');
    const stdout = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    const fetchImpl = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(JSON.stringify({ errors: false }), { status: 200 }),
    );
    const config: LoggingConfig = {
      level: 'trace',
      sinks: ['stdout', 'file', 'search'],
      file: { path },
      search: {
        node: 'http://search.test:9200',
        index: 'app-logs',
        flushBytes: 1000,
        flushIntervalMs: 60_000,
        maxBufferBytes: 1_000_000,
      },
    };

    const created = createLogger(
      config,
      { name: 'acme', env: 'test' },
      { fetch: fetchImpl },
    );
    created.logger.info('hello');
    await created.close();

    const line = JSON.parse(await readFile(path, 'utf8')) as Record<
      string,
      unknown
    >;
    expect(line).toMatchObject({
      level: 'info',
      service: 'acme',
      env: 'test',
      message: 'hello',
    });
    expect(line.time).toEqual(expect.any(String));
    expect(stdout).toHaveBeenCalledWith(
      expect.stringContaining('"message":"hello"'),
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
