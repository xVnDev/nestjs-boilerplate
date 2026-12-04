/**
 * @file E2E tests for the guarded Prometheus metrics endpoint.
 */

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

async function buildApp(): Promise<INestApplication> {
  const { AppModule } = await import('../src/app.module.js');
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe('Metrics endpoint (e2e)', () => {
  let app: INestApplication | undefined;
  const original = { ...process.env };

  afterEach(async () => {
    if (app) await app.close();
    app = undefined;
    process.env = { ...original };
  });

  it('returns 200 with auth token and prometheus content type', async () => {
    process.env.NODE_ENV = 'test';
    process.env.METRICS_ENABLED = 'true';
    process.env.METRICS_AUTH_TOKEN = 'e2e-secret';
    app = await buildApp();

    const res = await request(app.getHttpServer())
      .get('/metrics')
      .set('x-metrics-token', 'e2e-secret')
      .expect(200);

    expect(res.headers['content-type']).toContain('text/plain');
    expect(res.text).toContain('# HELP');
  });

  it('rejects unauthenticated requests', async () => {
    process.env.NODE_ENV = 'test';
    process.env.METRICS_ENABLED = 'true';
    process.env.METRICS_AUTH_TOKEN = 'e2e-secret';
    app = await buildApp();

    await request(app.getHttpServer()).get('/metrics').expect(403);
  });

  it('returns 404 when disabled', async () => {
    process.env.NODE_ENV = 'test';
    process.env.METRICS_ENABLED = 'false';
    process.env.METRICS_AUTH_TOKEN = 'e2e-secret';
    app = await buildApp();

    await request(app.getHttpServer())
      .get('/metrics')
      .set('x-metrics-token', 'e2e-secret')
      .expect(404);
  });
});
