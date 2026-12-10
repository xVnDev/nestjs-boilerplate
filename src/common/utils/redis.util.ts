import { z } from 'zod';

const redisEnvKeys = [
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_USERNAME',
  'REDIS_PASSWORD',
  'REDIS_DB',
  'REDIS_TLS',
] as const;

/**
 * Whether any Redis setting is present in the environment. Defaults are not
 * applied here: a feature that reuses this connection must only do so when the
 * app was actually configured for Redis.
 */
export const hasRedisConnectionConfig = (
  env: NodeJS.ProcessEnv = process.env,
): boolean => redisEnvKeys.some((key) => Boolean(env[key]));

export interface RedisConnectionOptions {
  host: string;
  port: number;
  username?: string;
  password?: string;
  db: number;
  tls?: Record<string, never>;
}

/**
 * The Redis connection shared by BullMQ and, when no cache URL is given, the
 * cache. Reading it from one place keeps both features on the same instance.
 */
export const redisConnectionOptions = (
  env: NodeJS.ProcessEnv = process.env,
): RedisConnectionOptions => ({
  host: env.REDIS_HOST || '127.0.0.1',
  port: z.coerce
    .number()
    .int()
    .min(1)
    .max(65_535)
    .default(6379)
    .parse(env.REDIS_PORT),
  username: env.REDIS_USERNAME || undefined,
  password: env.REDIS_PASSWORD || undefined,
  db: z.coerce.number().int().min(0).default(0).parse(env.REDIS_DB),
  ...(z.stringbool().default(false).parse(env.REDIS_TLS) ? { tls: {} } : {}),
});

/**
 * Turn connection options into the URL a Keyv Redis store expects. Credentials
 * are URL-encoded, TLS selects `rediss://`, an IPv6 host is bracketed and the
 * database goes into the path.
 */
export const redisUrlFromConnectionOptions = ({
  host,
  port,
  username,
  password,
  db,
  tls,
}: RedisConnectionOptions): string => {
  const credentials =
    username || password
      ? `${encodeURIComponent(username ?? '')}:${encodeURIComponent(password ?? '')}@`
      : '';
  // An IPv6 host needs brackets inside a URL.
  const hostname =
    host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;

  return `${tls ? 'rediss' : 'redis'}://${credentials}${hostname}:${port}/${db}`;
};
