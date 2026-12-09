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

    OBSERVE_APP_KEY?: string;
    OBSERVE_APP_SECRET?: string;
    OBSERVE_SERVICE_ID?: string;
  }
}
