import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { PasswordHasher, Public } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { Body, Controller, Post } from '@nestjs/common';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { createCache } from 'cache-manager';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { AppModule } from '../src/app.module.js';
import { requestIdMiddleware } from '../src/common/middleware/request-id.middleware.js';
import { setupCsrf } from '../src/common/setup/index.js';
import { validationMessages } from '../src/common/dto/validation-messages.js';
import { securityHeadersConfig } from '../src/config/index.js';
import {
  BreachCheckService,
  type BreachCheckResult,
} from '../src/modules/auth/services/breach-check.service.js';
import { DEFAULT_PASSWORD, signUp } from './helpers/auth.js';
import { isDbE2eEnabled, type TestAppContext } from './helpers/app.factory.js';
import { testEmail } from './helpers/http.js';

// Deterministic auth policies for this suite, set before the config factories
// are evaluated while the testing module compiles.
process.env.AUTH_PASSWORD_BREACH_CHECK = 'true';
process.env.AUTH_PASSWORD_BREACH_FAIL_OPEN = 'false';
process.env.AUTH_LOGIN_MAX_ATTEMPTS = '2';
process.env.AUTH_LOGIN_WINDOW = '1m';
process.env.AUTH_LOGIN_LOCKOUT_TTL = '1m';
process.env.AUTH_LOGIN_BACKOFF_BASE_MS = '1000';

/** A route with a strict body, so an unknown field is refused by the pipe. */
class ProbeDto extends createZodDto(
  z.object({ name: z.string().min(1, validationMessages.tooShort) }).strict(),
) {}

@Controller('security-probe')
class ProbeController {
  @Public()
  @Post()
  create(@Body() body: ProbeDto): ProbeDto {
    return body;
  }
}

/** The app as `main.ts` sets it up, with a fake breach lookup and cheap hashing. */
async function bootApp(): Promise<{
  app: INestApplication;
  dataSource: DataSource | null;
  mailbox: InMemoryMailTransport;
  cache: ReturnType<typeof createCache>;
  breach: { check: ReturnType<typeof vi.fn> };
}> {
  const mailbox = new InMemoryMailTransport();
  const cache = createCache();
  const breach = {
    check: vi.fn(async (_password: string): Promise<BreachCheckResult> => ({
      status: 'allowed',
      via: 'clean',
    })),
  };

  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
    controllers: [ProbeController],
  })
    .overrideProvider(MailTransport)
    .useValue(mailbox)
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .overrideProvider(CACHE_MANAGER)
    .useValue(cache)
    .overrideProvider(BreachCheckService)
    .useValue(breach)
    .compile();

  const app = moduleFixture.createNestApplication();
  app.use(requestIdMiddleware());
  app.useSecurityHeaders(securityHeadersConfig);
  setupCsrf(app);
  await app.init();

  const dbEnabled = isDbE2eEnabled();
  const dataSource = dbEnabled ? app.get(DataSource) : null;
  if (dataSource) {
    await dataSource.runMigrations();
  }

  return { app, dataSource, mailbox, cache, breach };
}

/** Clears user rows, mails and rate-limit counters between DB-backed tests. */
async function reset(ctx: {
  app: INestApplication;
  dataSource: DataSource | null;
  mailbox: InMemoryMailTransport;
  cache: ReturnType<typeof createCache>;
  breach: { check: ReturnType<typeof vi.fn> };
}): Promise<void> {
  if (ctx.dataSource) {
    await ctx.dataSource.query('TRUNCATE TABLE "users" CASCADE');
  }
  ctx.mailbox.clear();
  await ctx.cache.clear();
  ctx.breach.check.mockResolvedValue({ status: 'allowed', via: 'clean' });
}

describe('Security layers (e2e)', () => {
  let ctx: Awaited<ReturnType<typeof bootApp>>;

  beforeAll(async () => {
    ctx = await bootApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await reset(ctx);
  });

  describe('response headers and request boundaries', () => {
    it('sets the hardened headers on every response', async () => {
      const response = await request(ctx.app.getHttpServer())
        .get('/')
        .expect(200);

      expect(response.headers['content-security-policy']).toContain(
        "frame-ancestors 'none'",
      );
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['referrer-policy']).toBe(
        'strict-origin-when-cross-origin',
      );
      expect(response.headers['cross-origin-opener-policy']).toBe(
        'same-origin',
      );
      expect(response.headers['cross-origin-resource-policy']).toBe(
        'same-origin',
      );
      expect(response.headers['strict-transport-security']).toContain(
        'max-age=31536000',
      );
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('refuses a cross-site state-changing request before body parsing', async () => {
      await request(ctx.app.getHttpServer())
        .post('/security-probe')
        .set('Sec-Fetch-Site', 'cross-site')
        .send({ name: 'Ada' })
        .expect(403);

      await request(ctx.app.getHttpServer())
        .get('/')
        .set('Sec-Fetch-Site', 'cross-site')
        .expect(200);
    });

    it('refuses an oversized body', async () => {
      await request(ctx.app.getHttpServer())
        .post('/security-probe')
        .send({ name: 'x'.repeat(150_000) })
        .expect(413);
    });

    it('refuses a field the route does not name', async () => {
      const response = await request(ctx.app.getHttpServer())
        .post('/security-probe')
        .send({ name: 'Ada', extra: 'nope' })
        .expect(400);

      expect(response.body).toMatchObject({
        errorCode: 'validation_failed',
        details: expect.arrayContaining([
          expect.objectContaining({ code: 'validation.unrecognized_keys' }),
        ]),
      });
    });
  });

  describe.skipIf(!isDbE2eEnabled())('auth-facing protections', () => {
    it('answers a password-reset request the same for known and unknown addresses', async () => {
      const server = ctx.app.getHttpServer();
      const known = testEmail('forgot-known');
      const unknown = testEmail('forgot-unknown');
      await signUp(ctx as unknown as TestAppContext, known);

      const forKnown = await request(server)
        .post('/auth/password/forgot')
        .send({ email: known })
        .expect(202);
      const forUnknown = await request(server)
        .post('/auth/password/forgot')
        .send({ email: unknown })
        .expect(202);

      expect(forKnown.body).toEqual(forUnknown.body);
      expect(ctx.mailbox.find({ to: unknown })).toBeUndefined();
    });

    it('refuses a breached password before it creates an account', async () => {
      ctx.breach.check.mockResolvedValue({ status: 'breached', count: 42 });
      const address = testEmail('breached');

      const response = await request(ctx.app.getHttpServer())
        .post('/auth/sign-up')
        .send({ email: address, password: DEFAULT_PASSWORD })
        .expect(400);

      expect(response.body).toMatchObject({
        errorCode: 'password_breached',
        details: [{ field: 'password', code: 'auth.password.breached' }],
      });
      expect(
        await ctx.dataSource?.query('SELECT id FROM users WHERE email = $1', [
          address,
        ]),
      ).toEqual([]);
    });

    it('locks out repeated sign-in failures with a Retry-After header', async () => {
      const server = ctx.app.getHttpServer();
      const { user } = await signUp(
        ctx as unknown as TestAppContext,
        testEmail('lockout'),
      );

      const first = await request(server)
        .post('/auth/sign-in')
        .send({ email: user.email, password: 'wrong password' })
        .expect(401);
      expect(first.headers['retry-after']).toBeDefined();
      expect(first.body).toMatchObject({ errorCode: 'invalid_credentials' });

      const locked = await request(server)
        .post('/auth/sign-in')
        .send({ email: user.email, password: 'wrong password' })
        .expect(429);
      expect(locked.headers['retry-after']).toBeDefined();
      expect(locked.body).toMatchObject({
        errorCode: 'too_many_login_attempts',
      });

      // A correct password cannot get in while the key is locked out.
      await request(server)
        .post('/auth/sign-in')
        .send({ email: user.email, password: DEFAULT_PASSWORD })
        .expect(429);
    });
  });
});
