import { csrfConfig, type CsrfConfig } from './csrf.config.js';

const loadConfig = () => csrfConfig() as CsrfConfig;

const originalEnv = process.env;

const envKeys = [
  'CSRF_ENABLED',
  'CSRF_TRUSTED_ORIGINS',
  'CSRF_EXCLUDE',
] as const;

describe('csrfConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('defaults', () => {
    it('enables every route without exceptions', () => {
      expect(loadConfig()).toEqual({ enabled: true });
    });
  });

  describe('trusted origins', () => {
    it('splits and trims a comma separated list', () => {
      process.env.CSRF_TRUSTED_ORIGINS = 'https://admin.test, https://ops.test';

      expect(loadConfig().trustedOrigins).toEqual([
        'https://admin.test',
        'https://ops.test',
      ]);
    });

    it('leaves the option out without an origin', () => {
      expect(loadConfig()).not.toHaveProperty('trustedOrigins');
    });

    it('rejects an origin with a path', () => {
      process.env.CSRF_TRUSTED_ORIGINS = 'https://admin.test/login';

      expect(() => loadConfig()).toThrow(/serialized origin/);
    });

    it('rejects a wildcard', () => {
      process.env.CSRF_TRUSTED_ORIGINS = '*';

      expect(() => loadConfig()).toThrow();
    });

    it('rejects a value that is not a URL', () => {
      process.env.CSRF_TRUSTED_ORIGINS = 'admin.test';

      expect(() => loadConfig()).toThrow();
    });
  });

  describe('excluded routes', () => {
    it('splits and trims a comma separated list', () => {
      process.env.CSRF_EXCLUDE = 'webhooks/github, webhooks/stripe';

      expect(loadConfig().exclude).toEqual([
        'webhooks/github',
        'webhooks/stripe',
      ]);
    });

    it('leaves the option out without a route', () => {
      expect(loadConfig()).not.toHaveProperty('exclude');
    });
  });

  describe('enabled', () => {
    it.each(['0', 'false', 'no', 'off'])(
      'turns the protection off for %s',
      (value) => {
        process.env.CSRF_ENABLED = value;

        expect(loadConfig().enabled).toBe(false);
      },
    );

    it('rejects a value that is not a boolean', () => {
      process.env.CSRF_ENABLED = 'maybe';

      expect(() => loadConfig()).toThrow();
    });
  });
});
