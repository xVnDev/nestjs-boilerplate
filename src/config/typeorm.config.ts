import { registerAs } from '@nestjs/config';
import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { z } from 'zod';

export type TypeOrmConfig = TypeOrmModuleOptions;

/**
 * Whether the database module should be registered.
 *
 * The app, and its unit tests, boot without a database: PostgreSQL is only
 * reached once `DATABASE_ENABLED` is set.
 */
export const isTypeormEnabled = (
  env: NodeJS.ProcessEnv = process.env,
): boolean => z.stringbool().default(false).parse(env.DATABASE_ENABLED);

/**
 * PostgreSQL connection used by every repository in the app.
 *
 * `synchronize` is off by default because it changes the schema on boot, which
 * is only acceptable in development. Use migrations for production schemas.
 *
 * @see https://docs.nestjs.com/data/typeorm
 */
export const typeormConfig = registerAs<TypeOrmConfig>('typeorm', () => ({
  type: 'postgres',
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
  schema: process.env.DATABASE_SCHEMA || 'public',
  // Managed databases usually terminate TLS with a certificate the driver does
  // not know, so accept it instead of failing to connect.
  ssl: z.stringbool().default(false).parse(process.env.DATABASE_SSL)
    ? { rejectUnauthorized: false }
    : false,
  extra: {
    // Upper bound of the pg connection pool.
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
}));
