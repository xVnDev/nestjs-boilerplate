import { envValidationSchema } from './env.validation.js';

const parseOk = (input: Record<string, string>) => {
  const result = envValidationSchema.safeParse(input);
  if (!result.success) throw new Error(result.error.message);
  return result.data;
};

const parseIssues = (input: Record<string, string>) => {
  const result = envValidationSchema.safeParse(input);
  if (result.success) throw new Error('expected the parse to fail');
  return result.error.issues;
};

describe('envValidationSchema', () => {
  describe('defaults', () => {
    it('fills in every optional variable', () => {
      expect(parseOk({})).toEqual({
        NODE_ENV: 'development',
        APP_NAME: 'nestjs-boilerplate',
        PORT: 3000,
        HOST: '0.0.0.0',
        API_PREFIX: 'api',
        CORS_ENABLED: true,
        CORS_ORIGINS: '*',
        SHUTDOWN_HOOKS: true,
        LOG_LEVEL: 'info',
        LOG_SINKS: 'stdout',
        LOG_FILE_PATH: 'logs/app.log',
        LOG_SEARCH_NODE: 'http://localhost:9200',
        LOG_SEARCH_INDEX: 'app-logs',
        LOG_SEARCH_USERNAME: '',
        LOG_SEARCH_PASSWORD: '',
        LOG_SEARCH_API_KEY: '',
        LOG_SEARCH_FLUSH_BYTES: 1000,
        LOG_SEARCH_FLUSH_INTERVAL_MS: 5000,
        LOG_SEARCH_MAX_BUFFER_BYTES: 5_000_000,
        OBSERVE_APP_KEY: '',
        OBSERVE_APP_SECRET: '',
        OBSERVE_SERVICE_ID: 'nestjs-boilerplate',
      });
    });

    it('leaves variables outside the schema untouched', () => {
      expect(parseOk({ PATH: '/usr/bin' })).not.toHaveProperty('PATH');
    });
  });

  describe('coercion', () => {
    it('reads numbers from their string form', () => {
      expect(parseOk({ PORT: '8080' }).PORT).toBe(8080);
    });

    it('reads booleans from their string form', () => {
      expect(
        parseOk({ CORS_ENABLED: 'off', SHUTDOWN_HOOKS: 'yes' }),
      ).toMatchObject({ CORS_ENABLED: false, SHUTDOWN_HOOKS: true });
    });
  });

  describe('validation', () => {
    it('rejects an unsupported NODE_ENV', () => {
      expect(parseIssues({ NODE_ENV: 'staging' })[0].path).toEqual([
        'NODE_ENV',
      ]);
    });

    it.each(['abc', '0', '70000'])('rejects the invalid PORT %s', (port) => {
      expect(parseIssues({ PORT: port })[0].path).toEqual(['PORT']);
    });

    it('rejects an unsupported LOG_LEVEL', () => {
      expect(parseIssues({ LOG_LEVEL: 'verbose' })[0].path).toEqual([
        'LOG_LEVEL',
      ]);
    });

    it('rejects an invalid LOG_SEARCH_NODE', () => {
      expect(parseIssues({ LOG_SEARCH_NODE: 'not-a-url' })[0].path).toEqual([
        'LOG_SEARCH_NODE',
      ]);
    });
  });

  it('validates through the Standard Schema interface', async () => {
    const result = await envValidationSchema['~standard'].validate({});

    expect('issues' in result).toBe(false);
    if ('issues' in result) throw new Error('unexpected issues');
    expect(result.value).toMatchObject({ NODE_ENV: 'development', PORT: 3000 });
  });
});
