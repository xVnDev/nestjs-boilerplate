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
        CORS_METHODS: 'GET,HEAD,PUT,PATCH,POST,DELETE',
        CORS_ALLOWED_HEADERS: '',
        CORS_EXPOSED_HEADERS: '',
        CORS_CREDENTIALS: false,
        CORS_MAX_AGE: 86_400,
        SHUTDOWN_HOOKS: true,
        CSRF_ENABLED: true,
        CSRF_TRUSTED_ORIGINS: '',
        CSRF_EXCLUDE: '',
        THROTTLE_TTL_MS: 60_000,
        THROTTLE_LIMIT: 100,
        THROTTLE_BLOCK_DURATION_MS: 60_000,
        THROTTLE_ACCOUNT_TTL_MS: 900_000,
        THROTTLE_ACCOUNT_LIMIT: 5,
        EVENT_EMITTER_WILDCARD: true,
        EVENT_EMITTER_DELIMITER: '.',
        EVENT_EMITTER_MAX_LISTENERS: 20,
        EVENT_EMITTER_VERBOSE_MEMORY_LEAK: true,
        CACHE_NAMESPACE: 'cache',
        CACHE_TTL_MS: 60_000,
        CACHE_REDIS_URL: '',
        CACHE_REDIS_READ_URLS: '',
        REDIS_URL: '',
        DATABASE_ENABLED: false,
        DATABASE_URL: '',
        DATABASE_READ_URLS: '',
        DATABASE_HOST: '127.0.0.1',
        DATABASE_PORT: 5432,
        DATABASE_USERNAME: 'postgres',
        DATABASE_PASSWORD: 'postgres',
        DATABASE_NAME: 'nestjs_boilerplate',
        DATABASE_SCHEMA: 'public',
        DATABASE_SSL: false,
        DATABASE_POOL_SIZE: 10,
        DATABASE_SYNCHRONIZE: false,
        DATABASE_MIGRATIONS_RUN: false,
        DATABASE_LOGGING: false,
        DATABASE_RETRY_ATTEMPTS: 10,
        DATABASE_RETRY_DELAY_MS: 3_000,
        QUEUE_ENABLED: false,
        QUEUE_PREFIX: 'queue',
        REDIS_HOST: '127.0.0.1',
        REDIS_PORT: 6379,
        REDIS_USERNAME: '',
        REDIS_PASSWORD: '',
        REDIS_DB: 0,
        REDIS_TLS: false,
        QUEUE_JOB_ATTEMPTS: 3,
        QUEUE_JOB_BACKOFF_DELAY: 1_000,
        QUEUE_REMOVE_ON_COMPLETE: 1_000,
        QUEUE_REMOVE_ON_FAIL: 5_000,
        SCHEDULE_CRON_JOBS: true,
        SCHEDULE_INTERVALS: true,
        SCHEDULE_TIMEOUTS: true,
        AUTH_SECURITY_EVENTS_RETENTION_DAYS: 90,
        HTTP_CLIENT_USER_AGENT: 'nestjs-boilerplate',
        HTTP_CLIENT_TIMEOUT_MS: 10_000,
        HTTP_CLIENT_RETRY_ENABLED: true,
        HTTP_CLIENT_RETRY_ATTEMPTS: 3,
        HTTP_CLIENT_RETRY_DELAY_MS: 200,
        HTTP_CLIENT_RETRY_MAX_DELAY_MS: 30_000,
        I18N_DEFAULT_LOCALE: 'en',
        I18N_SUPPORTED_LOCALES: 'en,vi,pl',
        MAIL_TRANSPORT: 'file',
        MAIL_FROM: 'nestjs-boilerplate <no-reply@example.com>',
        MAIL_DIRECTORY: 'var/mail',
        SMTP_URL: '',
        RESEND_API_KEY: '',
        MAIL_RETRY_ENABLED: true,
        MAIL_RETRY_ATTEMPTS: 3,
        MAIL_RETRY_DELAY_MS: 1_000,
        MAIL_RETRY_MAX_DELAY_MS: 30_000,
        APP_URL: 'http://localhost:3000',
        JWT_SECRET: '',
        AUTH_JWT_ISSUER: '',
        AUTH_JWT_AUDIENCE: 'nestjs-boilerplate',
        AUTH_ACCESS_TOKEN_TTL: '15m',
        AUTH_REFRESH_TOKEN_TTL: '30d',
        AUTH_REFRESH_TOKEN_ABSOLUTE_TTL: '90d',
        AUTH_SESSION_ABSOLUTE_TTL: '7d',
        AUTH_SESSION_IDLE_TTL: '1d',
        AUTH_SESSION_TOUCH_INTERVAL: '1m',
        AUTH_SESSION_COOKIE_NAME: '',
        AUTH_SESSION_COOKIE_SECURE: true,
        AUTH_SESSION_COOKIE_SAME_SITE: 'lax',
        AUTH_EMAIL_VERIFICATION_PATH: '/verify-email',
        AUTH_PASSWORD_RESET_PATH: '/reset-password',
        AUTH_PASSWORD_LOG_N: 17,
        AUTH_PASSWORD_MIN_LENGTH: 12,
        AUTH_PASSWORD_MAX_LENGTH: 128,
        AUTH_PASSWORD_BREACH_CHECK: true,
        AUTH_PASSWORD_BREACH_FAIL_OPEN: true,
        AUTH_PASSWORD_BREACH_CACHE_TTL_MS: 86_400_000,
        AUTH_PASSWORD_BREACH_TIMEOUT_MS: 2_000,
        AUTH_LOGIN_MAX_ATTEMPTS: 5,
        AUTH_LOGIN_WINDOW: '15m',
        AUTH_LOGIN_LOCKOUT_TTL: '15m',
        AUTH_LOGIN_BACKOFF_BASE_MS: 500,
        AUTH_LOGIN_STUFFING_MAX_ACCOUNTS: 10,
        AUTH_LOGIN_STUFFING_WINDOW: '1h',
        AUTH_ALLOW_IN_MEMORY_STORAGE: false,
        TOTP_ENCRYPTION_KEYS: '',
        AUTH_MFA_ISSUER: 'nestjs-boilerplate',
        AUTH_MFA_WINDOW: 1,
        AUTH_MFA_MAX_ATTEMPTS: 5,
        AUTH_MFA_LOCKOUT_WINDOW: '15m',
        AUTH_MFA_RECOVERY_CODES: 10,
        AUTH_MFA_PENDING_TTL: '10m',
        AUTH_MAGIC_LINK_PATH: '/magic-link',
        AUTH_MAGIC_LINK_TTL: '15m',
        AUTH_MAGIC_LINK_BIND_TO_BROWSER: true,
        AUTH_MAGIC_LINK_CODE_ENABLED: true,
        AUTH_MAGIC_LINK_CODE_LENGTH: 6,
        AUTH_MAGIC_LINK_CODE_MAX_ATTEMPTS: 5,
        AUTH_MAGIC_LINK_CODE_MAX_PER_EMAIL: 3,
        AUTH_MAGIC_LINK_CODE_TTL: '15m',
        AUTH_HANDOFF_ALLOWED_REDIRECT_URIS: '',
        AUTH_HANDOFF_TTL: '2m',
        AUTH_HANDOFF_MAX_PENDING_PER_USER: 5,
        GOOGLE_CLIENT_ID: '',
        GOOGLE_CLIENT_SECRET: '',
        AUTH_PASSKEY_RP_ID: '',
        AUTH_PASSKEY_RP_NAME: '',
        AUTH_PASSKEY_ORIGINS: '',
        STORAGE_DRIVER: 'local',
        STORAGE_ROOT: 'storage',
        STORAGE_SIGNING_KEY: '',
        S3_ENDPOINT: '',
        S3_REGION: 'us-east-1',
        S3_PUBLIC_BUCKET: '',
        S3_PRIVATE_BUCKET: '',
        S3_PUBLIC_URL: '',
        S3_FORCE_PATH_STYLE: false,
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

    it('rejects a negative CORS_MAX_AGE', () => {
      expect(parseIssues({ CORS_MAX_AGE: '-1' })[0].path).toEqual([
        'CORS_MAX_AGE',
      ]);
    });

    it('rejects a non-positive THROTTLE_LIMIT', () => {
      expect(parseIssues({ THROTTLE_LIMIT: '0' })[0].path).toEqual([
        'THROTTLE_LIMIT',
      ]);
    });

    it('rejects an invalid CACHE_REDIS_URL', () => {
      expect(parseIssues({ CACHE_REDIS_URL: 'not-a-url' })[0].path).toEqual([
        'CACHE_REDIS_URL',
      ]);
    });

    it('rejects an invalid REDIS_URL', () => {
      expect(parseIssues({ REDIS_URL: 'not-a-url' })[0].path).toEqual([
        'REDIS_URL',
      ]);
    });

    it('rejects an invalid CACHE_REDIS_READ_URLS entry', () => {
      expect(
        parseIssues({
          CACHE_REDIS_URL: 'redis://localhost:6379',
          CACHE_REDIS_READ_URLS: 'redis://replica-1:6379,not-a-url',
        })[0].path,
      ).toEqual(['CACHE_REDIS_READ_URLS']);
    });

    it('rejects an invalid DATABASE_URL', () => {
      expect(parseIssues({ DATABASE_URL: 'not-a-url' })[0].path).toEqual([
        'DATABASE_URL',
      ]);
    });

    it('rejects an invalid DATABASE_READ_URLS entry', () => {
      expect(
        parseIssues({
          DATABASE_READ_URLS: 'postgres://replica:5432/app,not-a-url',
        })[0].path,
      ).toEqual(['DATABASE_READ_URLS']);
    });

    it('rejects an invalid authentication duration', () => {
      expect(parseIssues({ AUTH_ACCESS_TOKEN_TTL: '15' })[0].path).toEqual([
        'AUTH_ACCESS_TOKEN_TTL',
      ]);
    });

    it('rejects a scrypt cost outside the supported range', () => {
      expect(parseIssues({ AUTH_PASSWORD_LOG_N: '9' })[0].path).toEqual([
        'AUTH_PASSWORD_LOG_N',
      ]);
    });

    it('rejects a password minimum under the safe floor', () => {
      expect(parseIssues({ AUTH_PASSWORD_MIN_LENGTH: '4' })[0].path).toEqual([
        'AUTH_PASSWORD_MIN_LENGTH',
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
