// `process.env` only ever holds strings, and every one of them can be missing
// when the process starts. `envValidationSchema` applies the defaults once the
// config module loads.
declare namespace NodeJS {
  interface ProcessEnv {
    NODE_ENV?: string;

    APP_NAME?: string;
    PORT?: string;
    HOST?: string;
    API_PREFIX?: string;
    CORS_ENABLED?: string;
    CORS_ORIGINS?: string;
    CORS_METHODS?: string;
    CORS_ALLOWED_HEADERS?: string;
    CORS_EXPOSED_HEADERS?: string;
    CORS_CREDENTIALS?: string;
    CORS_MAX_AGE?: string;
    SHUTDOWN_HOOKS?: string;

    CSRF_ENABLED?: string;
    CSRF_TRUSTED_ORIGINS?: string;
    CSRF_EXCLUDE?: string;

    THROTTLE_TTL_MS?: string;
    THROTTLE_LIMIT?: string;
    THROTTLE_BLOCK_DURATION_MS?: string;
    THROTTLE_ACCOUNT_TTL_MS?: string;
    THROTTLE_ACCOUNT_LIMIT?: string;

    EVENT_EMITTER_WILDCARD?: string;
    EVENT_EMITTER_DELIMITER?: string;
    EVENT_EMITTER_MAX_LISTENERS?: string;
    EVENT_EMITTER_VERBOSE_MEMORY_LEAK?: string;

    CACHE_NAMESPACE?: string;
    CACHE_TTL_MS?: string;
    CACHE_REDIS_URL?: string;
    CACHE_REDIS_READ_URLS?: string;
    REDIS_URL?: string;

    DATABASE_ENABLED?: string;
    DATABASE_URL?: string;
    DATABASE_READ_URLS?: string;
    DATABASE_HOST?: string;
    DATABASE_PORT?: string;
    DATABASE_USERNAME?: string;
    DATABASE_PASSWORD?: string;
    DATABASE_NAME?: string;
    DATABASE_SCHEMA?: string;
    DATABASE_SSL?: string;
    DATABASE_POOL_SIZE?: string;
    DATABASE_SYNCHRONIZE?: string;
    DATABASE_MIGRATIONS_RUN?: string;
    DATABASE_LOGGING?: string;
    DATABASE_RETRY_ATTEMPTS?: string;
    DATABASE_RETRY_DELAY_MS?: string;

    QUEUE_ENABLED?: string;
    QUEUE_PREFIX?: string;
    REDIS_HOST?: string;
    REDIS_PORT?: string;
    REDIS_USERNAME?: string;
    REDIS_PASSWORD?: string;
    REDIS_DB?: string;
    REDIS_TLS?: string;
    QUEUE_JOB_ATTEMPTS?: string;
    QUEUE_JOB_BACKOFF_DELAY?: string;
    QUEUE_REMOVE_ON_COMPLETE?: string;
    QUEUE_REMOVE_ON_FAIL?: string;

    SCHEDULE_CRON_JOBS?: string;
    SCHEDULE_INTERVALS?: string;
    SCHEDULE_TIMEOUTS?: string;

    HTTP_CLIENT_USER_AGENT?: string;
    HTTP_CLIENT_TIMEOUT_MS?: string;
    HTTP_CLIENT_RETRY_ENABLED?: string;
    HTTP_CLIENT_RETRY_ATTEMPTS?: string;
    HTTP_CLIENT_RETRY_DELAY_MS?: string;
    HTTP_CLIENT_RETRY_MAX_DELAY_MS?: string;

    I18N_DEFAULT_LOCALE?: string;
    I18N_SUPPORTED_LOCALES?: string;

    MAIL_TRANSPORT?: string;
    MAIL_FROM?: string;
    MAIL_DIRECTORY?: string;
    SMTP_URL?: string;
    RESEND_API_KEY?: string;
    MAIL_RETRY_ENABLED?: string;
    MAIL_RETRY_ATTEMPTS?: string;
    MAIL_RETRY_DELAY_MS?: string;
    MAIL_RETRY_MAX_DELAY_MS?: string;

    APP_URL?: string;

    JWT_SECRET?: string;
    AUTH_JWT_ISSUER?: string;
    AUTH_JWT_AUDIENCE?: string;
    AUTH_ACCESS_TOKEN_TTL?: string;
    AUTH_REFRESH_TOKEN_TTL?: string;
    AUTH_REFRESH_TOKEN_ABSOLUTE_TTL?: string;
    AUTH_SESSION_ABSOLUTE_TTL?: string;
    AUTH_SESSION_IDLE_TTL?: string;
    AUTH_SESSION_TOUCH_INTERVAL?: string;
    AUTH_SESSION_COOKIE_NAME?: string;
    AUTH_SESSION_COOKIE_SECURE?: string;
    AUTH_SESSION_COOKIE_SAME_SITE?: string;
    AUTH_EMAIL_VERIFICATION_PATH?: string;
    AUTH_PASSWORD_RESET_PATH?: string;
    AUTH_PASSWORD_LOG_N?: string;
    AUTH_ALLOW_IN_MEMORY_STORAGE?: string;

    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;

    AUTH_PASSKEY_RP_ID?: string;
    AUTH_PASSKEY_RP_NAME?: string;
    AUTH_PASSKEY_ORIGINS?: string;

    STORAGE_DRIVER?: string;
    STORAGE_ROOT?: string;
    STORAGE_SIGNING_KEY?: string;
    S3_ENDPOINT?: string;
    S3_REGION?: string;
    S3_PUBLIC_BUCKET?: string;
    S3_PRIVATE_BUCKET?: string;
    S3_PUBLIC_URL?: string;
    S3_FORCE_PATH_STYLE?: string;

    // Standard AWS variables, read by `@nestjs/storage` when the S3 disks do
    // not receive credentials explicitly.
    AWS_ACCESS_KEY_ID?: string;
    AWS_SECRET_ACCESS_KEY?: string;
    AWS_SESSION_TOKEN?: string;
    AWS_REGION?: string;
    AWS_DEFAULT_REGION?: string;

    OBSERVE_APP_KEY?: string;
    OBSERVE_APP_SECRET?: string;
    OBSERVE_SERVICE_ID?: string;
  }
}
