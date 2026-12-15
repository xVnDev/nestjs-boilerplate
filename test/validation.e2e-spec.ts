import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Public } from '@nestjs/authentication';
import type { INestApplication } from '@nestjs/common';
import { Body, Controller, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createCache } from 'cache-manager';
import { createZodDto } from 'nestjs-zod';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { z } from 'zod';
import { AppModule } from '../src/app.module.js';
import { validationMessages } from '../src/common/dto/validation-messages.js';
import { requestIdMiddleware } from '../src/common/middleware/request-id.middleware.js';

/** A request body the global pipe has to refuse. */
class ProbeDto extends createZodDto(
  z.object({
    email: z.email(validationMessages.invalidEmail),
    name: z.string().min(2, validationMessages.tooShort),
  }),
) {}

/** A route that exists only for this test, so the app's global pipe runs. */
@Controller('probe')
class ProbeController {
  @Public()
  @Post()
  create(@Body() body: ProbeDto): ProbeDto {
    return body;
  }
}

describe('Validation envelope (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    })
      .overrideProvider(CACHE_MANAGER)
      .useValue(createCache())
      .compile();

    app = moduleFixture.createNestApplication();
    app.use(requestIdMiddleware());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers a refused body with the translated envelope', async () => {
    const response = await request(app.getHttpServer())
      .post('/probe')
      .set('x-lang', 'vi')
      .set('x-request-id', 'probe-1')
      .send({ email: 'not-an-email', name: 'a' })
      .expect(400);

    expect(response.body).toEqual({
      statusCode: 400,
      errorCode: 'validation_failed',
      message: 'Yêu cầu không hợp lệ',
      details: [
        { field: 'email', code: 'validation.email.invalid' },
        {
          field: 'name',
          code: 'validation.too_small.string',
          params: { minimum: 2, inclusive: true },
        },
      ],
      requestId: 'probe-1',
    });
    expect(response.headers['x-request-id']).toBe('probe-1');
  });

  it('lets a valid body through', async () => {
    const body = { email: 'ada@example.com', name: 'Ada' };

    const response = await request(app.getHttpServer())
      .post('/probe')
      .send(body)
      .expect(201);

    expect(response.body).toEqual(body);
  });
});
