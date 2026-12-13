import type { ConsoleLoggerOptions } from '@nestjs/common';

describe('loggerConfig', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
    vi.resetModules();
  });

  async function loadConfig() {
    const mod = await import('./logger.config.js');
    return mod.loggerConfig as ConsoleLoggerOptions;
  }

  it('uses colored text logs with timestamps outside production', async () => {
    process.env.NODE_ENV = 'development';

    await expect(loadConfig()).resolves.toEqual({
      json: false,
      colors: true,
      timestamp: true,
      forceConsole: false,
      compact: false,
      maxArrayLength: 100,
      maxStringLength: 10_000,
      sorted: false,
      depth: 5,
      showHidden: false,
      breakLength: Infinity,
      structuredParams: true,
      flattenParams: false,
      redact: [
        'password',
        'passwd',
        'secret',
        'token',
        'hash',
        'authorization',
        'cookie',
        'credential',
        'apiKey',
        'api-key',
        'session',
      ],
    });
  });

  it('uses JSON logs in production for ECS log collectors', async () => {
    process.env.NODE_ENV = 'production';

    await expect(loadConfig()).resolves.toEqual({
      json: true,
      colors: true,
      timestamp: true,
      forceConsole: false,
      compact: false,
      maxArrayLength: 100,
      maxStringLength: 10_000,
      sorted: false,
      depth: 5,
      showHidden: false,
      breakLength: Infinity,
      structuredParams: true,
      flattenParams: false,
      redact: [
        'password',
        'passwd',
        'secret',
        'token',
        'hash',
        'authorization',
        'cookie',
        'credential',
        'apiKey',
        'api-key',
        'session',
      ],
    });
  });

  it('defaults to non-production formatting when NODE_ENV is unset', async () => {
    delete process.env.NODE_ENV;

    await expect(loadConfig()).resolves.toEqual({
      json: false,
      colors: true,
      timestamp: true,
      forceConsole: false,
      compact: false,
      maxArrayLength: 100,
      maxStringLength: 10_000,
      sorted: false,
      depth: 5,
      showHidden: false,
      breakLength: Infinity,
      structuredParams: true,
      flattenParams: false,
      redact: [
        'password',
        'passwd',
        'secret',
        'token',
        'hash',
        'authorization',
        'cookie',
        'credential',
        'apiKey',
        'api-key',
        'session',
      ],
    });
  });

  it('keeps sensitive-field redaction enabled by default', async () => {
    delete process.env.NODE_ENV;

    const config = await loadConfig();
    expect(config.redact).toEqual(
      expect.arrayContaining([
        'password',
        'passwd',
        'secret',
        'token',
        'hash',
        'authorization',
        'cookie',
        'credential',
        'apiKey',
        'api-key',
        'session',
      ]),
    );
  });
});
