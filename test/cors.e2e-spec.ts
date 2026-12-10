import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupCors } from '../src/common/setup/index.js';

describe('CORS (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupCors(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers an allowed origin with the wildcard header', async () => {
    const response = await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'https://app.test')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe('*');
  });

  it('answers the preflight request instead of the route', async () => {
    const response = await request(app.getHttpServer())
      .options('/')
      .set('Origin', 'https://app.test')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(response.headers['access-control-allow-methods']).toContain('POST');
  });
});
