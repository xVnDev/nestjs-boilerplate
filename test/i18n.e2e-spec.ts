import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { AuthenticationError, Public } from '@nestjs/authentication';
import type { CanActivate, INestApplication } from '@nestjs/common';
import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { I18nService } from '@nestjs/i18n';
import { Test } from '@nestjs/testing';
import { Throttle, minutes } from '@nestjs/throttler';
import { createCache } from 'cache-manager';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { z } from 'zod';
import { AppModule } from '../src/app.module.js';
import { validationMessages } from '../src/common/dto/validation-messages.js';

/** A request body the global pipe has to refuse. */
class ProbeDto extends createZodDto(
  z.object({
    email: z.email(validationMessages.invalidEmail),
    name: z.string().min(2, validationMessages.tooShort),
  }),
) {}

/**
 * What the auth guard throws for a request that carries no credential. The
 * real guard comes with the auth stack, which needs PostgreSQL; this keeps the
 * locale of a 401 testable without a database.
 */
class MissingCredentialsGuard implements CanActivate {
  canActivate(): boolean {
    throw new AuthenticationError(undefined, { code: 'missing_credentials' });
  }
}

/** Routes that exist only for these tests, so the global layers run. */
@Controller('i18n-probe')
class ProbeController {
  @Public()
  @Post()
  create(@Body() body: ProbeDto): ProbeDto {
    return body;
  }

  @Public()
  @Get('guarded')
  @UseGuards(MissingCredentialsGuard)
  guarded(): { ok: boolean } {
    return { ok: true };
  }

  @Public()
  @Get('limited')
  @Throttle({ default: { limit: 1, ttl: minutes(1) } })
  limited(): { ok: boolean } {
    return { ok: true };
  }
}

/**
 * The translated envelope, seen from the outside: a refused body, a request
 * without a credential, and a request over the rate limit. Every case is
 * checked in Vietnamese and Polish, where a fallback to English would show.
 */
describe('Localized errors (e2e)', () => {
  let app: INestApplication<App>;
  let i18n: I18nService;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      // The counters live in the shared cache now, and `.env` may point it at
      // a Redis that keeps them across tests: give every test its own.
      .overrideProvider(CACHE_MANAGER)
      .useValue(createCache())
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    i18n = app.get(I18nService);
  });

  afterEach(async () => {
    await app.close();
  });

  describe.each(['vi', 'pl'])('%s', (locale) => {
    it('translates a refused body', async () => {
      const response = await request(app.getHttpServer())
        .post('/i18n-probe')
        .set('x-lang', locale)
        .send({ email: 'not-an-email', name: 'a' })
        .expect(400);

      expect(response.body).toMatchObject({
        statusCode: 400,
        errorCode: 'validation_failed',
        message: i18n.translate('validation.failed', { locale }),
      });
      expect(response.body.details).toEqual(
        expect.arrayContaining([
          { field: 'email', code: 'validation.email.invalid' },
          {
            field: 'name',
            code: 'validation.too_small.string',
            params: { minimum: 2, inclusive: true },
          },
        ]),
      );
      expect(response.body.message).not.toBe('Request validation failed');
    });

    it('translates a request without a credential', async () => {
      const response = await request(app.getHttpServer())
        .get('/i18n-probe/guarded')
        .set('x-lang', locale)
        .expect(401);

      expect(response.body).toMatchObject({
        statusCode: 401,
        errorCode: 'missing_credentials',
        message: i18n.translate('auth.errors.missing_credentials', { locale }),
      });
    });

    it('translates a request over the rate limit', async () => {
      const server = app.getHttpServer();

      await request(server)
        .get('/i18n-probe/limited')
        .set('x-lang', locale)
        .expect(200);

      const response = await request(server)
        .get('/i18n-probe/limited')
        .set('x-lang', locale)
        .expect(429);

      expect(response.headers['retry-after']).toBeDefined();
      expect(response.body).toMatchObject({
        statusCode: 429,
        errorCode: 'rate_limited',
        message: i18n.translate('errors.http.429', { locale }),
      });
    });
  });

  /** A locale the app does not support resolves to the default `en` catalog. */
  describe('unsupported locale', () => {
    it('answers a refused body in English', async () => {
      const response = await request(app.getHttpServer())
        .post('/i18n-probe')
        .set('x-lang', 'de')
        .send({ email: 'not-an-email', name: 'a' })
        .expect(400);

      expect(response.body).toMatchObject({
        statusCode: 400,
        errorCode: 'validation_failed',
        message: i18n.translate('validation.failed', { locale: 'en' }),
      });
    });

    it('answers a missing credential in English', async () => {
      const response = await request(app.getHttpServer())
        .get('/i18n-probe/guarded')
        .set('x-lang', 'de')
        .expect(401);

      expect(response.body).toMatchObject({
        statusCode: 401,
        errorCode: 'missing_credentials',
        message: i18n.translate('auth.errors.missing_credentials', {
          locale: 'en',
        }),
      });
    });

    it('answers a rate-limited request in English', async () => {
      const server = app.getHttpServer();

      await request(server)
        .get('/i18n-probe/limited')
        .set('x-lang', 'de')
        .expect(200);

      const response = await request(server)
        .get('/i18n-probe/limited')
        .set('x-lang', 'de')
        .expect(429);

      expect(response.body).toMatchObject({
        statusCode: 429,
        errorCode: 'rate_limited',
        message: i18n.translate('errors.http.429', { locale: 'en' }),
      });
    });
  });
});
