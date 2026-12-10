import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

describe('Rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('reports the remaining budget of the window', async () => {
    const response = await request(app.getHttpServer()).get('/').expect(200);

    expect(response.headers['x-ratelimit-limit']).toBe('100');
    expect(response.headers['x-ratelimit-remaining']).toBe('99');
  });

  it('rejects the requests over the limit with a 429', async () => {
    const server = app.getHttpServer();

    for (let i = 0; i < 100; i += 1) {
      await request(server).get('/').expect(200);
    }

    const response = await request(server).get('/').expect(429);

    expect(response.headers['retry-after']).toBeDefined();
  });
});
