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
    SHUTDOWN_HOOKS?: string;

    LOG_LEVEL?: string;
    LOG_SINKS?: string;
    LOG_FILE_PATH?: string;
    LOG_SEARCH_NODE?: string;
    LOG_SEARCH_INDEX?: string;
    LOG_SEARCH_USERNAME?: string;
    LOG_SEARCH_PASSWORD?: string;
    LOG_SEARCH_API_KEY?: string;
    LOG_SEARCH_FLUSH_BYTES?: string;
    LOG_SEARCH_FLUSH_INTERVAL_MS?: string;
    LOG_SEARCH_MAX_BUFFER_BYTES?: string;

    OBSERVE_APP_KEY?: string;
    OBSERVE_APP_SECRET?: string;
    OBSERVE_SERVICE_ID?: string;
  }
}
