import { appConfig, nodeEnvs, type AppConfig } from './app.config.js';

const loadConfig = () => appConfig() as AppConfig;

const originalEnv = process.env;

const envKeys = [
  'NODE_ENV',
  'APP_NAME',
  'PORT',
  'HOST',
  'API_PREFIX',
  'CORS_ENABLED',
  'CORS_ORIGINS',
  'SHUTDOWN_HOOKS',
] as const;

describe('appConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('env', () => {
    it('keeps every supported NODE_ENV value', () => {
      for (const env of nodeEnvs) {
        process.env.NODE_ENV = env;
        expect(loadConfig().env).toBe(env);
      }
    });

    it('defaults to "development" when NODE_ENV is unset', () => {
      expect(loadConfig().env).toBe('development');
    });

    it('falls back to "development" for an unsupported NODE_ENV', () => {
      process.env.NODE_ENV = 'nonsense';
      expect(loadConfig().env).toBe('development');
    });
  });

  describe('defaults', () => {
    it('falls back to the boilerplate values', () => {
      expect(loadConfig()).toEqual({
        env: 'development',
        name: 'nestjs-boilerplate',
        port: 3000,
        host: '0.0.0.0',
        apiPrefix: 'api',
        corsEnabled: true,
        corsOrigins: ['*'],
        shutdownHooks: true,
      });
    });
  });

  describe('overrides', () => {
    it('reads every value from the environment', () => {
      process.env.NODE_ENV = 'production';
      process.env.APP_NAME = 'acme';
      process.env.PORT = '8080';
      process.env.HOST = '127.0.0.1';
      process.env.API_PREFIX = 'v1';
      process.env.CORS_ENABLED = 'false';
      process.env.CORS_ORIGINS = 'https://a.test, https://b.test';
      process.env.SHUTDOWN_HOOKS = 'no';

      expect(loadConfig()).toEqual({
        env: 'production',
        name: 'acme',
        port: 8080,
        host: '127.0.0.1',
        apiPrefix: 'v1',
        corsEnabled: false,
        corsOrigins: ['https://a.test', 'https://b.test'],
        shutdownHooks: false,
      });
    });
  });

  describe('booleans', () => {
    it.each(['1', 'true', 'yes', 'on'])('parses %s as enabled', (value) => {
      process.env.CORS_ENABLED = value;
      process.env.SHUTDOWN_HOOKS = value;

      const config = loadConfig();
      expect(config.corsEnabled).toBe(true);
      expect(config.shutdownHooks).toBe(true);
    });

    it.each(['0', 'false', 'no', 'off'])('parses %s as disabled', (value) => {
      process.env.CORS_ENABLED = value;
      process.env.SHUTDOWN_HOOKS = value;

      const config = loadConfig();
      expect(config.corsEnabled).toBe(false);
      expect(config.shutdownHooks).toBe(false);
    });

    it('defaults CORS and shutdown hooks to enabled', () => {
      const config = loadConfig();
      expect(config.corsEnabled).toBe(true);
      expect(config.shutdownHooks).toBe(true);
    });
  });

  describe('corsOrigins', () => {
    it('defaults to a wildcard', () => {
      expect(loadConfig().corsOrigins).toEqual(['*']);
    });

    it('splits and trims a comma separated list', () => {
      process.env.CORS_ORIGINS = 'https://a.test, https://b.test';
      expect(loadConfig().corsOrigins).toEqual([
        'https://a.test',
        'https://b.test',
      ]);
    });
  });
});
