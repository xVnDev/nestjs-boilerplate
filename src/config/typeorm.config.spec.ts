import { isTypeormEnabled, typeormConfig } from './typeorm.config.js';
import type { TypeOrmConfig } from './typeorm.config.js';

const loadConfig = () => typeormConfig() as TypeOrmConfig;

const originalEnv = process.env;

const envKeys = [
  'DATABASE_ENABLED',
  'DATABASE_HOST',
  'DATABASE_PORT',
  'DATABASE_USERNAME',
  'DATABASE_PASSWORD',
  'DATABASE_NAME',
  'DATABASE_SCHEMA',
  'DATABASE_SSL',
  'DATABASE_POOL_SIZE',
  'DATABASE_SYNCHRONIZE',
  'DATABASE_LOGGING',
  'DATABASE_RETRY_ATTEMPTS',
  'DATABASE_RETRY_DELAY_MS',
] as const;

describe('typeormConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to a disabled local PostgreSQL connection', () => {
    expect(isTypeormEnabled()).toBe(false);
    expect(loadConfig()).toEqual({
      type: 'postgres',
      host: '127.0.0.1',
      port: 5432,
      username: 'postgres',
      password: 'postgres',
      database: 'nestjs_boilerplate',
      schema: 'public',
      ssl: false,
      extra: { max: 10 },
      synchronize: false,
      logging: false,
      autoLoadEntities: true,
      retryAttempts: 10,
      retryDelay: 3_000,
    });
  });

  it('reads the connection, pool and retry policy from the environment', () => {
    process.env.DATABASE_ENABLED = 'true';
    process.env.DATABASE_HOST = 'db.internal';
    process.env.DATABASE_PORT = '5433';
    process.env.DATABASE_USERNAME = 'app';
    process.env.DATABASE_PASSWORD = 'secret';
    process.env.DATABASE_NAME = 'app';
    process.env.DATABASE_SCHEMA = 'tenant';
    process.env.DATABASE_SSL = 'true';
    process.env.DATABASE_POOL_SIZE = '20';
    process.env.DATABASE_SYNCHRONIZE = 'true';
    process.env.DATABASE_LOGGING = 'true';
    process.env.DATABASE_RETRY_ATTEMPTS = '5';
    process.env.DATABASE_RETRY_DELAY_MS = '1000';

    expect(isTypeormEnabled()).toBe(true);
    expect(loadConfig()).toMatchObject({
      host: 'db.internal',
      port: 5433,
      username: 'app',
      password: 'secret',
      database: 'app',
      schema: 'tenant',
      ssl: { rejectUnauthorized: false },
      extra: { max: 20 },
      synchronize: true,
      logging: true,
      retryAttempts: 5,
      retryDelay: 1_000,
    });
  });

  it('treats empty connection values as unset', () => {
    process.env.DATABASE_HOST = '';
    process.env.DATABASE_USERNAME = '';
    process.env.DATABASE_PASSWORD = '';
    process.env.DATABASE_NAME = '';
    process.env.DATABASE_SCHEMA = '';

    expect(loadConfig()).toMatchObject({
      host: '127.0.0.1',
      username: 'postgres',
      password: 'postgres',
      database: 'nestjs_boilerplate',
      schema: 'public',
    });
  });

  it('rejects an invalid port', () => {
    process.env.DATABASE_PORT = '70000';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an empty connection pool', () => {
    process.env.DATABASE_POOL_SIZE = '0';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects a retry limit below one', () => {
    process.env.DATABASE_RETRY_ATTEMPTS = '0';

    expect(() => loadConfig()).toThrow();
  });
});
