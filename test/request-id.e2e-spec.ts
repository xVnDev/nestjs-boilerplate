import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { requestIdMiddleware } from '../src/common/middleware/request-id.middleware.js';

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('x-request-id (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(requestIdMiddleware());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('gives a response without a client id a UUID', async () => {
    const response = await request(app.getHttpServer()).get('/').expect(200);

    expect(response.headers['x-request-id']).toMatch(UUID);
    expect(response.headers.vary).toContain('Accept-Language');
    expect(response.headers.vary).toContain('x-lang');
  });

  it('echoes the id a client sent', async () => {
    const response = await request(app.getHttpServer())
      .get('/')
      .set('x-request-id', 'gateway-123')
      .expect(200);

    expect(response.headers['x-request-id']).toBe('gateway-123');
  });

  it('replaces an id that is not a single short token', async () => {
    const response = await request(app.getHttpServer())
      .get('/')
      .set('x-request-id', 'not a token')
      .expect(200);

    expect(response.headers['x-request-id']).toMatch(UUID);
  });

  it('carries the id on an error response', async () => {
    const response = await request(app.getHttpServer())
      .get('/missing')
      .set('x-request-id', 'gateway-123')
      .expect(404);

    expect(response.headers['x-request-id']).toBe('gateway-123');
  });
});
