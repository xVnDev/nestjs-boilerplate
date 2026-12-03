/**
 * @file E2E: sliding-window burst and cooldown.
 */

import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  canStartPostgres,
  startPostgres,
} from './support/postgres-container.js';

@Controller('sliding-window-test')
class SlidingWindowTestController {
  @Get()
  get() {
    return { ok: true };
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe.skipIf(!canStartPostgres())('sliding-window rate limit (e2e)', () => {
  let app: INestApplication;
  let container: any;

  beforeAll(async () => {
    const pg = await startPostgres();
    container = pg.container;
    process.env.DATABASE_URL = pg.url;
    process.env.NODE_ENV = 'test';
    process.env.THROTTLE_TTL_MS = '60000';
    process.env.THROTTLE_LIMIT = '1000';
    process.env.RATE_LIMIT_SLIDING_ENABLED = 'true';
    process.env.RATE_LIMIT_SLIDING_WINDOW_MS = '250';
    process.env.RATE_LIMIT_SLIDING_MAX = '2';
    process.env.RATE_LIMIT_SLIDING_KEY_PREFIX = 'e2e:sw';

    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [SlidingWindowTestController],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  }, 120000);

  afterAll(async () => {
    if (app) await app.close();
    if (container) await container.stop();
  });

  it('allows burst up to max, returns 429, then recovers after window', async () => {
    const server = app.getHttpServer();
    await request(server).get('/sliding-window-test').expect(200);
    await request(server).get('/sliding-window-test').expect(200);

    const blocked = await request(server).get('/sliding-window-test');
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();

    await sleep(300);

    await request(server).get('/sliding-window-test').expect(200);
  });

  it('does not break existing throttler on unrelated route', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
  });
});
