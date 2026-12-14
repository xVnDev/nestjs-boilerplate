import type { ArgumentMetadata, INestApplication, Type } from '@nestjs/common';
import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { I18nContext, I18nModule, i18nIssueMessage } from '@nestjs/i18n';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { z } from 'zod';
import { i18nOptions } from '../../config/i18n.config.js';
import { LocalizedZodValidationPipe } from './localized-zod-validation.pipe.js';

const emailSchema = z.object({
  email: z.email(i18nIssueMessage('validation.email.invalid')),
});

class EmailDto extends createZodDto(emailSchema) {}

const nestedSchema = z.object({
  profile: z.object({
    city: z
      .string()
      .min(2, i18nIssueMessage('validation.too_small.string', { min: 2 })),
  }),
});

class NestedDto extends createZodDto(nestedSchema) {}

class CoercedDto extends createZodDto(
  z.object({ age: z.coerce.number().int().min(0) }),
) {}

class PlainKeyDto extends createZodDto(
  z.object({ slug: z.string().regex(/^[a-z]+$/, 'validation.email.invalid') }),
) {}

class ImplicitDto extends createZodDto(z.object({ email: z.email() })) {}

class ImplicitTooSmallDto extends createZodDto(
  z.object({ name: z.string().min(2) }),
) {}

class CustomDto extends createZodDto(
  z.object({ code: z.string().refine((value) => value === 'ok') }),
) {}

class OptionalBodyDto extends createZodDto(
  z.object({ label: z.string().optional() }).strict(),
) {}

class MalformedKeyDto extends createZodDto(
  z.object({ email: z.email('$i18n:validation.email.invalid|not json') }),
) {}

class ArrayParamsDto extends createZodDto(
  z.object({ email: z.email('$i18n:validation.email.invalid|[]') }),
) {}

@Controller('validation')
class ValidationController {
  @Post('email')
  email(@Body() body: EmailDto): EmailDto {
    return body;
  }

  @Post('nested')
  nested(@Body() body: NestedDto): NestedDto {
    return body;
  }

  @Post('coerced')
  coerced(@Body() body: CoercedDto): CoercedDto {
    return body;
  }

  @Post('optional')
  optional(@Body() body: OptionalBodyDto): OptionalBodyDto {
    return body;
  }

  @Post('schema')
  fromSchema(@Body({ schema: emailSchema }) body: z.infer<typeof emailSchema>) {
    return body;
  }

  @Get('query')
  query(@Query('q') q: string) {
    return { q };
  }
}

@Module({
  imports: [I18nModule.forRoot(i18nOptions())],
  controllers: [ValidationController],
  providers: [
    LocalizedZodValidationPipe,
    { provide: APP_PIPE, useExisting: LocalizedZodValidationPipe },
  ],
})
class ValidationTestModule {}

const bodyMetadata = (metatype: Type<unknown>): ArgumentMetadata => ({
  type: 'body',
  metatype,
});

const bodyOf = (error: unknown): Record<string, unknown> =>
  (error as { getResponse: () => unknown }).getResponse() as Record<
    string,
    unknown
  >;

async function rejection(
  run: () => Promise<unknown>,
): Promise<Record<string, unknown>> {
  try {
    await run();
  } catch (error) {
    return bodyOf(error);
  }

  throw new Error('expected the pipe to reject the value');
}

describe('LocalizedZodValidationPipe', () => {
  let app: INestApplication<App>;
  let pipe: LocalizedZodValidationPipe;
  let context: I18nContext;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ValidationTestModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    pipe = moduleRef.get(LocalizedZodValidationPipe);
    context = moduleRef.get(I18nContext);
  });

  afterAll(async () => {
    await app.close();
  });

  const transform = <T>(
    value: T,
    metadata: ArgumentMetadata,
    locale = 'en',
  ): Promise<T> => context.run(locale, () => pipe.transform(value, metadata));

  describe('over HTTP', () => {
    it('answers a refused body in the language of Accept-Language', async () => {
      const response = await request(app.getHttpServer())
        .post('/validation/email')
        .set('Accept-Language', 'vi')
        .send({ email: 'not-an-email' })
        .expect(400);

      expect(response.body).toEqual({
        statusCode: 400,
        errorCode: 'validation_failed',
        message: 'Yêu cầu không hợp lệ',
        details: [{ field: 'email', code: 'validation.email.invalid' }],
      });
      expect(response.headers['content-language']).toBe('vi');
    });

    it('answers another locale from the same catalogs', async () => {
      const response = await request(app.getHttpServer())
        .post('/validation/email')
        .set('Accept-Language', 'pl')
        .send({ email: 'not-an-email' })
        .expect(400);

      expect(response.body.message).toBe('Żądanie jest nieprawidłowe');
    });

    it('returns the parsed value when the body is valid', async () => {
      const response = await request(app.getHttpServer())
        .post('/validation/coerced')
        .send({ age: '7' })
        .expect(201);

      expect(response.body).toEqual({ age: 7 });
    });

    it('reports the dotted path of a nested field', async () => {
      const response = await request(app.getHttpServer())
        .post('/validation/nested')
        .set('Accept-Language', 'en')
        .send({ profile: { city: 'A' } })
        .expect(400);

      expect(response.body.message).toBe('The request is invalid');
      expect(response.body.details).toEqual([
        {
          field: 'profile.city',
          code: 'validation.too_small.string',
          params: { min: 2, minimum: 2, inclusive: true },
        },
      ]);
    });

    it('validates a schema given to the parameter decorator', async () => {
      const response = await request(app.getHttpServer())
        .post('/validation/schema')
        .set('Accept-Language', 'vi')
        .send({ email: 'not-an-email' })
        .expect(400);

      expect(response.body.details).toEqual([
        { field: 'email', code: 'validation.email.invalid' },
      ]);
    });

    it('treats a request without a body as an empty one', async () => {
      const response = await request(app.getHttpServer())
        .post('/validation/optional')
        .expect(201);

      expect(response.body).toEqual({});
    });

    it('leaves a parameter without a schema alone', async () => {
      const response = await request(app.getHttpServer())
        .get('/validation/query')
        .query({ q: 'kept' })
        .expect(200);

      expect(response.body).toEqual({ q: 'kept' });
    });
  });

  describe('without a request', () => {
    it('uses the locale of the context', async () => {
      const body = await rejection(() =>
        transform({ email: 'not-an-email' }, bodyMetadata(EmailDto), 'vi'),
      );

      expect(body.message).toBe('Yêu cầu không hợp lệ');
    });

    it('falls back to the default locale outside one', async () => {
      const body = await rejection(() =>
        context.run(undefined, () =>
          pipe.transform({ email: 'not-an-email' }, bodyMetadata(EmailDto)),
        ),
      );

      expect(body.message).toBe('The request is invalid');
    });

    it('names the whole value when the issue has no path', async () => {
      const body = await rejection(() =>
        transform(null, bodyMetadata(EmailDto)),
      );

      expect(body.details).toEqual([
        {
          field: '$',
          code: 'validation.invalid_type',
          params: { expected: 'object' },
        },
      ]);
    });

    it('passes an absent body to a schema whose fields are optional', async () => {
      await expect(
        transform(undefined, bodyMetadata(OptionalBodyDto)),
      ).resolves.toEqual({});
    });

    it('takes a plain catalog key used as the message', async () => {
      const body = await rejection(() =>
        transform({ slug: 'UPPER' }, bodyMetadata(PlainKeyDto)),
      );

      expect(body.details).toEqual([
        { field: 'slug', code: 'validation.email.invalid' },
      ]);
    });

    it('looks the key up from the issue code when the message is none', async () => {
      const body = await rejection(() =>
        transform({ email: 'not-an-email' }, bodyMetadata(ImplicitDto)),
      );

      expect(body.details).toEqual([
        { field: 'email', code: 'validation.invalid_format' },
      ]);
    });

    it('picks the most specific issue-code key the catalogs hold', async () => {
      const body = await rejection(() =>
        transform({ name: 'A' }, bodyMetadata(ImplicitTooSmallDto)),
      );

      expect(body.details).toEqual([
        {
          field: 'name',
          code: 'validation.too_small.string',
          params: { minimum: 2, inclusive: true },
        },
      ]);
    });

    it('names the library rule when the catalogs hold no key', async () => {
      const body = await rejection(() =>
        transform({ email: 1 }, bodyMetadata(ImplicitDto)),
      );

      expect(body.details).toEqual([
        {
          field: 'email',
          code: 'validation.invalid_type',
          params: { expected: 'string' },
        },
      ]);
    });

    it('keeps the least specific key when no translation exists', async () => {
      const body = await rejection(() =>
        transform({ code: 'nope' }, bodyMetadata(CustomDto)),
      );

      expect(body.details).toEqual([
        { field: 'code', code: 'validation.custom' },
      ]);
    });

    it('keeps an explicit key when its values are not JSON', async () => {
      const body = await rejection(() =>
        transform({ email: 'not-an-email' }, bodyMetadata(MalformedKeyDto)),
      );

      expect(body.details).toEqual([
        { field: 'email', code: 'validation.email.invalid' },
      ]);
    });

    it('keeps an explicit key when its values are not an object', async () => {
      const body = await rejection(() =>
        transform({ email: 'not-an-email' }, bodyMetadata(ArrayParamsDto)),
      );

      expect(body.details).toEqual([
        { field: 'email', code: 'validation.email.invalid' },
      ]);
    });

    it('returns the value for a parameter without a schema', async () => {
      await expect(
        transform('kept', { type: 'param', metatype: String }),
      ).resolves.toBe('kept');
    });

    it('skips a custom parameter unless asked to validate it', async () => {
      await expect(
        transform('kept', { type: 'custom', metatype: EmailDto }),
      ).resolves.toBe('kept');
    });
  });
});
