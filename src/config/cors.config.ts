import type { CorsOptions } from '@nestjs/common';
import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export interface CorsConfig extends CorsOptions {
  /** Applies the CORS policy only when `true`. */
  enabled: boolean;
}

/** Splits a comma-separated list, trimming entries and dropping empty ones. */
const list = (value: string): string[] =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

/**
 * A browser origin in its serialized form, `scheme://host[:port]`, as it
 * appears in the `Origin` header. A path, credentials or the default port make
 * the entry impossible to match, so they are rejected at startup.
 */
const serializedOrigin = z
  .url()
  .refine((value) => new URL(value).origin === value, {
    message: 'must be a serialized origin such as https://app.example.com',
  });

const parseOrigins = (value: string): string[] => {
  const origins = list(value);

  for (const origin of origins) {
    if (origin !== '*') serializedOrigin.parse(origin);
  }

  if (origins.length > 1 && origins.includes('*')) {
    throw new Error(
      'CORS_ORIGINS cannot mix "*" with explicit origins: list every origin instead.',
    );
  }

  return origins;
};

/**
 * Defaults for cross-origin requests.
 *
 * Every response gets an `Access-Control-Allow-Origin` header for the listed
 * origins, and preview requests are answered from the CORS middleware. The
 * wildcard allows every origin but cannot carry cookies or credentials, so
 * `CORS_CREDENTIALS=true` needs the explicit origins instead. An empty
 * `CORS_ORIGINS` allows none.
 *
 * @see https://docs.nestjs.com/security/cors
 */
export const corsConfig = registerAs<CorsConfig>('cors', () => {
  const origins = parseOrigins(process.env.CORS_ORIGINS ?? '*');
  const credentials = z
    .stringbool()
    .default(false)
    .parse(process.env.CORS_CREDENTIALS);

  if (credentials && origins.includes('*')) {
    throw new Error(
      'CORS_CREDENTIALS=true requires explicit CORS_ORIGINS: browsers reject credentials on the "*" origin.',
    );
  }

  const allowedHeaders = list(process.env.CORS_ALLOWED_HEADERS ?? '');
  const exposedHeaders = list(process.env.CORS_EXPOSED_HEADERS ?? '');

  return {
    enabled: z.stringbool().default(true).parse(process.env.CORS_ENABLED),
    origin: origins.length === 1 && origins[0] === '*' ? '*' : origins,
    methods: list(process.env.CORS_METHODS ?? 'GET,HEAD,PUT,PATCH,POST,DELETE'),
    // Without an allow list the middleware echoes the requested headers.
    ...(allowedHeaders.length > 0 && { allowedHeaders }),
    ...(exposedHeaders.length > 0 && { exposedHeaders }),
    credentials,
    // How long, in seconds, a browser may cache the preflight response.
    maxAge: z.coerce
      .number()
      .int()
      .min(0)
      .default(86_400)
      .parse(process.env.CORS_MAX_AGE),
  };
});
