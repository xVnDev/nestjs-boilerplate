import { registerAs } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export type TypeOrmConfig = TypeOrmModuleOptions;

/** The compiled or source directory the migration files are globbed from. */
export const migrationsDirectory = fileURLToPath(
  new URL('../typeorm/migrations', import.meta.url),
);

/** The migration files `TypeOrmModule` and the TypeORM CLI load. */
export const migrationFiles = join(migrationsDirectory, '*.{ts,js}');

/**
 * Whether the database module should be registered.
 *
 * The app, and its unit tests, boot without a database: PostgreSQL is only
 * reached once `DATABASE_ENABLED` is set.
 */
export const isTypeormEnabled = (
  env: NodeJS.ProcessEnv = process.env,
): boolean => z.stringbool().default(false).parse(env.DATABASE_ENABLED);

const parseUrl = (value: string | undefined) =>
  z
    .url()
    .optional()
    .parse(value || undefined);

const parseUrlList = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter((url) => url.length > 0)
    .map((url) => z.url().parse(url));

/**
 * PostgreSQL connection used by every repository in the app.
 *
 * `DATABASE_URL` sets the whole primary connection and wins over the discrete
 * `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`
 * and `DATABASE_NAME` settings, which build the primary when it is empty.
 *
 * With `DATABASE_READ_URLS`, TypeORM opens a pool on the primary and one on
 * every read replica: writes, transactions and `master` query runners use the
 * primary, while ordinary `SELECT`s are sent to a replica picked at random.
 * Without it, every query uses the primary.
 *
 * `synchronize` is off by default because it changes the schema on boot, which
 * is only acceptable in development. Use migrations for production schemas.
 *
 * @see https://docs.nestjs.com/data/typeorm
 */
export const typeormConfig = registerAs<TypeOrmConfig>('typeorm', () => {
  // Managed databases usually terminate TLS with a certificate the driver does
  // not know, so accept it instead of failing to connect.
  const ssl = z.stringbool().default(false).parse(process.env.DATABASE_SSL)
    ? { rejectUnauthorized: false }
    : false;
  const primaryUrl = parseUrl(process.env.DATABASE_URL);
  const readUrls = parseUrlList(process.env.DATABASE_READ_URLS);

  // A full URL carries every credential at once, including characters that
  // would otherwise need escaping. The discrete settings remain the fallback.
  const primary = primaryUrl
    ? { url: primaryUrl }
    : {
        host: process.env.DATABASE_HOST || '127.0.0.1',
        port: z.coerce
          .number()
          .int()
          .min(1)
          .max(65_535)
          .default(5432)
          .parse(process.env.DATABASE_PORT),
        username: process.env.DATABASE_USERNAME || 'postgres',
        password: process.env.DATABASE_PASSWORD || 'postgres',
        database: process.env.DATABASE_NAME || 'nestjs_boilerplate',
      };

  return {
    type: 'postgres',
    // TypeORM opens one pool per credential in replication mode, so the TLS
    // options travel with the primary and every replica instead of the root.
    ...(readUrls.length > 0
      ? {
          replication: {
            master: { ...primary, ssl },
            // Every read starts on one of these replicas, picked at random.
            slaves: readUrls.map((url) => ({ url, ssl })),
            // Reads use a replica unless a query runner asks for the master.
            defaultMode: 'slave' as const,
          },
        }
      : { ...primary, ssl }),
    schema: process.env.DATABASE_SCHEMA || 'public',
    extra: {
      // Upper bound of the pg connection pool, applied to each replication
      // pool: the primary and every replica get their own.
      max: z.coerce
        .number()
        .int()
        .positive()
        .default(10)
        .parse(process.env.DATABASE_POOL_SIZE),
    },
    // Never let the app rewrite the schema outside development.
    synchronize: z
      .stringbool()
      .default(false)
      .parse(process.env.DATABASE_SYNCHRONIZE),
    // Applied at startup only when asked: a deploy runs the CLI first.
    migrations: [migrationFiles],
    migrationsRun: z
      .stringbool()
      .default(false)
      .parse(process.env.DATABASE_MIGRATIONS_RUN),
    logging: z.stringbool().default(false).parse(process.env.DATABASE_LOGGING),
    // Entities registered with `TypeOrmModule.forFeature()` are loaded
    // automatically, without listing them here.
    autoLoadEntities: true,
    retryAttempts: z.coerce
      .number()
      .int()
      .positive()
      .default(10)
      .parse(process.env.DATABASE_RETRY_ATTEMPTS),
    retryDelay: z.coerce
      .number()
      .int()
      .min(0)
      .default(3_000)
      .parse(process.env.DATABASE_RETRY_DELAY_MS),
  };
});
