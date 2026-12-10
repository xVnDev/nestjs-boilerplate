import { corsConfig, type CorsConfig } from './cors.config.js';

const loadConfig = () => corsConfig() as CorsConfig;

const originalEnv = process.env;

const envKeys = [
  'CORS_ENABLED',
  'CORS_ORIGINS',
  'CORS_METHODS',
  'CORS_ALLOWED_HEADERS',
  'CORS_EXPOSED_HEADERS',
  'CORS_CREDENTIALS',
  'CORS_MAX_AGE',
] as const;

describe('corsConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('defaults', () => {
    it('allows every origin without credentials', () => {
      expect(loadConfig()).toEqual({
        enabled: true,
        origin: '*',
        methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
        credentials: false,
        maxAge: 86_400,
      });
    });
  });

  describe('origins', () => {
    it('splits and trims a comma separated list', () => {
      process.env.CORS_ORIGINS = 'https://a.test, https://b.test';

      expect(loadConfig().origin).toEqual(['https://a.test', 'https://b.test']);
    });

    it('keeps a single origin in a list', () => {
      process.env.CORS_ORIGINS = 'https://app.test';

      expect(loadConfig().origin).toEqual(['https://app.test']);
    });

    it('keeps the wildcard as a string', () => {
      process.env.CORS_ORIGINS = '*';

      expect(loadConfig().origin).toBe('*');
    });

    it('allows no origin when the list is empty', () => {
      process.env.CORS_ORIGINS = '';

      expect(loadConfig().origin).toEqual([]);
    });

    it('rejects a wildcard mixed with explicit origins', () => {
      process.env.CORS_ORIGINS = '*,https://app.test';

      expect(() => loadConfig()).toThrow(/cannot mix "\*"/);
    });

    it('rejects an origin with a path', () => {
      process.env.CORS_ORIGINS = 'https://app.test/admin';

      expect(() => loadConfig()).toThrow(/serialized origin/);
    });

    it('rejects an origin with the default port spelled out', () => {
      process.env.CORS_ORIGINS = 'https://app.test:443';

      expect(() => loadConfig()).toThrow(/serialized origin/);
    });

    it('rejects a value that is not a URL', () => {
      process.env.CORS_ORIGINS = 'app.test';

      expect(() => loadConfig()).toThrow();
    });
  });

  describe('credentials', () => {
    it('allows credentials on explicit origins', () => {
      process.env.CORS_ORIGINS = 'https://app.test';
      process.env.CORS_CREDENTIALS = 'true';

      expect(loadConfig()).toMatchObject({
        origin: ['https://app.test'],
        credentials: true,
      });
    });

    it('rejects credentials on the wildcard origin', () => {
      process.env.CORS_CREDENTIALS = 'true';

      expect(() => loadConfig()).toThrow(/requires explicit CORS_ORIGINS/);
    });
  });

  describe('methods and headers', () => {
    it('reads the allowed methods', () => {
      process.env.CORS_METHODS = 'GET,POST';

      expect(loadConfig().methods).toEqual(['GET', 'POST']);
    });

    it('echoes the requested headers without an allow list', () => {
      expect(loadConfig()).not.toHaveProperty('allowedHeaders');
    });

    it('reads the allowed headers', () => {
      process.env.CORS_ALLOWED_HEADERS = 'content-type, authorization';

      expect(loadConfig().allowedHeaders).toEqual([
        'content-type',
        'authorization',
      ]);
    });

    it('reads the exposed headers', () => {
      process.env.CORS_EXPOSED_HEADERS = 'x-request-id';

      expect(loadConfig().exposedHeaders).toEqual(['x-request-id']);
    });
  });

  describe('max age', () => {
    it('reads a positive number of seconds', () => {
      process.env.CORS_MAX_AGE = '600';

      expect(loadConfig().maxAge).toBe(600);
    });

    it('keeps preflight caching off at zero', () => {
      process.env.CORS_MAX_AGE = '0';

      expect(loadConfig().maxAge).toBe(0);
    });

    it('rejects a negative value', () => {
      process.env.CORS_MAX_AGE = '-1';

      expect(() => loadConfig()).toThrow();
    });

    it('rejects a non-numeric value', () => {
      process.env.CORS_MAX_AGE = 'soon';

      expect(() => loadConfig()).toThrow();
    });
  });

  describe('enabled', () => {
    it.each(['0', 'false', 'no', 'off'])(
      'turns the policy off for %s',
      (value) => {
        process.env.CORS_ENABLED = value;

        expect(loadConfig().enabled).toBe(false);
      },
    );

    it('rejects a value that is not a boolean', () => {
      process.env.CORS_ENABLED = 'maybe';

      expect(() => loadConfig()).toThrow();
    });
  });
});
