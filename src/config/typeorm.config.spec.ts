import { isTypeormEnabled, typeormConfig } from './typeorm.config.js';
import type { TypeOrmConfig } from './typeorm.config.js';

const loadConfig = () => typeormConfig() as TypeOrmConfig;

const originalEnv = process.env;

const envKeys = [
  'DATABASE_ENABLED',
  'DATABASE_URL',
  'DATABASE_READ_URLS',
  'DATABASE_HOST',
  'DATABASE_PORT',
  'DATABASE_USERNAME',
  'DATABASE_PASSWORD',
  'DATABASE_NAME',
  'DATABASE_SCHEMA',
  'DATABASE_SSL',
  'DATABASE_POOL_SIZE',
  'DATABASE_SYNCHRONIZE',
  'DATABASE_MIGRATIONS_RUN',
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
      migrations: [expect.stringMatching(/[\\/]migrations[\\/]\*\.\{ts,js\}$/)],
      migrationsRun: false,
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
    process.env.DATABASE_MIGRATIONS_RUN = 'true';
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
      migrationsRun: true,
      logging: true,
      retryAttempts: 5,
      retryDelay: 1_000,
    });
  });

  it('treats empty connection values as unset', () => {
    process.env.DATABASE_URL = '';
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

  it('uses DATABASE_URL as the whole primary connection', () => {
    process.env.DATABASE_URL = 'postgres://app:secret@db.internal:5433/app';
    process.env.DATABASE_HOST = 'ignored.internal';

    const config = loadConfig();

    expect(config).toMatchObject({
      url: 'postgres://app:secret@db.internal:5433/app',
      ssl: false,
    });
    expect(config).not.toHaveProperty('host');
  });

  it('keeps the primary when DATABASE_READ_URLS is unset', () => {
    process.env.DATABASE_URL = 'postgres://primary:5432/app';

    expect(loadConfig()).not.toHaveProperty('replication');
  });

  it('sends reads to the replicas in DATABASE_READ_URLS', () => {
    process.env.DATABASE_URL = 'postgres://primary:5432/app';
    process.env.DATABASE_READ_URLS =
      ' postgres://replica-1:5432/app , postgres://replica-2:5432/app ';

    const config = loadConfig();

    expect(config).toMatchObject({
      replication: {
        master: { url: 'postgres://primary:5432/app', ssl: false },
        slaves: [
          { url: 'postgres://replica-1:5432/app', ssl: false },
          { url: 'postgres://replica-2:5432/app', ssl: false },
        ],
        defaultMode: 'slave',
      },
    });
    expect(config).not.toHaveProperty('host');
  });

  it('builds the master from the discrete settings without DATABASE_URL', () => {
    process.env.DATABASE_HOST = 'primary.internal';
    process.env.DATABASE_PORT = '5433';
    process.env.DATABASE_USERNAME = 'app';
    process.env.DATABASE_PASSWORD = 'secret';
    process.env.DATABASE_NAME = 'app';
    process.env.DATABASE_READ_URLS = 'postgres://replica:5432/app';

    expect(loadConfig()).toMatchObject({
      replication: {
        master: {
          host: 'primary.internal',
          port: 5433,
          username: 'app',
          password: 'secret',
          database: 'app',
          ssl: false,
        },
        slaves: [{ url: 'postgres://replica:5432/app', ssl: false }],
      },
    });
  });

  it('applies the TLS options to the master and every replica', () => {
    process.env.DATABASE_SSL = 'true';
    process.env.DATABASE_URL = 'postgres://primary:5432/app';
    process.env.DATABASE_READ_URLS = 'postgres://replica:5432/app';

    expect(loadConfig()).toMatchObject({
      replication: {
        master: { ssl: { rejectUnauthorized: false } },
        slaves: [{ ssl: { rejectUnauthorized: false } }],
      },
    });
  });

  it('ignores empty entries in DATABASE_READ_URLS', () => {
    process.env.DATABASE_READ_URLS = ' , ';

    expect(loadConfig()).not.toHaveProperty('replication');
  });

  it('rejects an invalid DATABASE_URL', () => {
    process.env.DATABASE_URL = 'not-a-url';

    expect(() => loadConfig()).toThrow();
  });

  it('rejects an invalid DATABASE_READ_URLS entry', () => {
    process.env.DATABASE_READ_URLS = 'postgres://replica:5432/app,not-a-url';

    expect(() => loadConfig()).toThrow();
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
