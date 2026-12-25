import type { INestApplication } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { createCache, type Cache } from 'cache-manager';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module.js';
import { setupOpenApi } from '../../src/common/setup/index.js';
import { isTypeormEnabled } from '../../src/config/index.js';

export interface TestAppContext {
  app: INestApplication;
  mailbox: InMemoryMailTransport;
  dataSource: DataSource;
  cache: Cache;
}

/** True when the DB-backed e2e suites can run (Postgres + a real JWT secret). */
export function isDbE2eEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return isTypeormEnabled(env) && (env.JWT_SECRET ?? '').length >= 32;
}

/**
 * Boots the real app with the in-memory mailbox, a cheap password hasher and a
 * fresh in-process cache, then runs migrations. Use only when `isDbE2eEnabled()`.
 */
export async function createTestApp(
  options: { setupOpenApi?: boolean } = {},
): Promise<TestAppContext> {
  const mailbox = new InMemoryMailTransport();
  const cache = createCache();

  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(MailTransport)
    .useValue(mailbox)
    // The default scrypt cost is for production; a test can be cheaper.
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    // A cache of its own: `.env` may point the app's cache at a Redis that
    // this machine does not run, and the account flows read it.
    .overrideProvider(CACHE_MANAGER)
    .useValue(cache)
    .compile();

  const app = moduleFixture.createNestApplication();
  // `main.ts` mounts the references on boot; suites that inspect them ask for
  // the same wiring here instead of building a second app.
  if (options.setupOpenApi) {
    await setupOpenApi(app);
  }
  await app.init();

  const dataSource = app.get(DataSource);
  await dataSource.runMigrations();

  return { app, mailbox, dataSource, cache: app.get<Cache>(CACHE_MANAGER) };
}

/** Wipes user-owned rows and the per-route rate-limit counters between tests. */
export async function resetTestState(context: TestAppContext): Promise<void> {
  await context.dataSource.query(`TRUNCATE TABLE "users" CASCADE`);
  context.mailbox.clear();
  await context.cache.clear();
}

export async function closeTestApp(context: TestAppContext): Promise<void> {
  await context.app.close();
}
