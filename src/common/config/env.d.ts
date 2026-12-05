/**
 * Environment variables are always strings at the process boundary; the Joi
 * schema in `env.validation.ts` converts them into the typed values that
 * `ConfigService` exposes to the application.
 */
declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NODE_ENV?: 'development' | 'production' | 'test';
      PORT?: string;
      MAIL_HOST?: string;
      REDIS_URL?: string;
      JWT_PRIVATE_KEY_PATH?: string;
      JWT_PUBLIC_KEY_PATH?: string;
      OBSERVE_APP_KEY?: string;
      OBSERVE_APP_SECRET?: string;
      OBSERVE_SERVICE_ID?: string;
      METRICS_ENABLED?: string;
      METRICS_PATH?: string;
      METRICS_AUTH_HEADER?: string;
      METRICS_AUTH_TOKEN_ENV?: string;
      METRICS_AUTH_TOKEN?: string;
      OTEL_SERVICE_NAME?: string;
      OTEL_ENABLED?: string;
      OTEL_EXPORTER_TYPE?: 'otlp' | 'none';
      OTEL_SAMPLE_RATE?: string;
      OTEL_EXPORTER_OTLP_ENDPOINT?: string;
    }
  }
}

export {};
