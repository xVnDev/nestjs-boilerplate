/**
 * @file E2E: Prometheus metric families and PII/label-cardinality guards.
 */

import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { faker } from '@faker-js/faker';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  canStartPostgres,
  startPostgres,
} from './support/postgres-container.js';
import {
  CIRCUIT_BREAKER_PORT,
  RESILIENCE_EXECUTOR,
} from '../src/modules/shared/ports/tokens.js';
import type { ResilienceExecutor } from '../src/modules/shared/ports/resilience-executor.port.js';
import type { CircuitBreakerPort } from '../src/modules/shared/ports/circuit-breaker.port.js';

@Controller('metrics-test')
class MetricsTestController {
  @Get('ping')
  ping(): { ok: boolean } {
    return { ok: true };
  }
}

@Module({ controllers: [MetricsTestController] })
class MetricsTestModule {}

async function buildApp(): Promise<INestApplication> {
  const { AppModule } = await import('../src/app.module.js');
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, MetricsTestModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe.skipIf(!canStartPostgres())('Metrics (e2e)', () => {
  let app: INestApplication | undefined;
  let container: { stop(): Promise<unknown> } | undefined;
  const original = { ...process.env };

  beforeAll(async () => {
    const pg = await startPostgres();
    container = pg.container;
    process.env.DATABASE_URL = pg.url;
  }, 60_000);

  afterEach(async () => {
    if (app) await app.close();
    app = undefined;
    process.env = {
      ...original,
      DATABASE_URL: process.env.DATABASE_URL ?? original.DATABASE_URL,
    };
  });

  afterAll(async () => {
    process.env = { ...original };
    if (container) await container.stop();
  });

  it('exposes expected metric families and keeps labels PII-free/bounded', async () => {
    const piiEmail = faker.internet.email().toLowerCase();
    const piiPassword = faker.internet.password({ length: 16 });
    const piiToken = `Bearer ${faker.string.alphanumeric(24)}`;
    const piiUserId = faker.string.uuid();
    const piiIp = '203.0.113.77';

    process.env.NODE_ENV = 'test';
    process.env.METRICS_ENABLED = 'true';
    process.env.METRICS_AUTH_TOKEN = 'e2e-metrics-secret';
    process.env.RATE_LIMIT_SLIDING_ENABLED = 'true';
    process.env.RATE_LIMIT_SLIDING_WINDOW_MS = '60000';
    process.env.RATE_LIMIT_SLIDING_MAX = '2';
    process.env.RATE_LIMIT_SLIDING_KEY_PREFIX = 'e2e-metrics';

    app = await buildApp();
    const server = app.getHttpServer();

    // Exercise a normal request (includes faker PII in headers).
    await request(server)
      .get('/metrics-test/ping')
      .set('x-forwarded-for', piiIp)
      .set('authorization', piiToken)
      .set('x-user-id', piiUserId)
      .set('x-user-email', piiEmail)
      .expect(200);

    // Trigger rate-limit rejection (same IP bucket).
    await request(server)
      .get('/metrics-test/ping')
      .set('x-forwarded-for', piiIp)
      .expect(200);
    await request(server)
      .get('/metrics-test/ping')
      .set('x-forwarded-for', piiIp)
      .expect(429);

    // Trigger a circuit-breaker transition.
    const executor = app.get<ResilienceExecutor>(RESILIENCE_EXECUTOR as any);
    const breaker = app.get<CircuitBreakerPort>(CIRCUIT_BREAKER_PORT as any);
    const key = 'metrics-e2e:breaker';
    for (let i = 0; i < 5; i++) {
      await executor
        .execute(async () => {
          throw new Error('forced failure');
        }, key)
        .catch(() => undefined);
    }
    expect(['CLOSED', 'OPEN', 'HALF_OPEN']).toContain(breaker.state(key));

    const res = await request(server)
      .get('/metrics')
      .set('x-metrics-token', 'e2e-metrics-secret')
      .expect(200);

    const body = res.text;
    expect(res.headers['content-type']).toContain('text/plain');

    // Expected metric families/types.
    expect(body).toContain(
      '# TYPE http_server_request_duration_seconds histogram',
    );
    expect(body).toContain('# TYPE rate_limit_rejections_total counter');
    expect(body).toContain(
      '# TYPE circuit_breaker_state_transitions_total counter',
    );
    expect(body).toContain('# TYPE key_rotation_operations_total counter');
    expect(body).toContain('# TYPE field_encryption_operations_total counter');
    expect(body).toContain('rate_limit_rejections_total');
    expect(body).toContain('circuit_breaker_state_transitions_total');

    // PII deny-list scan (no emails/tokens/passwords/raw IP/user ids).
    expect(body).not.toContain(piiEmail);
    expect(body).not.toContain(piiPassword);
    expect(body).not.toContain(piiToken);
    expect(body).not.toContain(piiUserId);
    expect(body).not.toContain(piiIp);
    expect(body.toLowerCase()).not.toContain('authorization');
    expect(body).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);

    // Label-cardinality guard: route labels must be templates/bounded, not concrete IDs/PII.
    const routeLabels = [...body.matchAll(/route="([^"]*)"/g)].map((m) => m[1]);
    expect(routeLabels.length).toBeGreaterThan(0);
    for (const route of routeLabels) {
      expect(route).not.toContain(piiEmail);
      expect(route).not.toContain(piiUserId);
      expect(route).not.toMatch(/\/\d{2,}(?=\/|$)/); // no raw numeric ids
      expect(route).not.toMatch(
        /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/i,
      );
      expect(route.startsWith('/') || route === 'unmatched').toBe(true);
    }

    // Status class labels are bounded.
    const statusClasses = [...body.matchAll(/status_class="([^"]*)"/g)].map(
      (m) => m[1],
    );
    for (const sc of statusClasses) {
      expect(['1xx', '2xx', '3xx', '4xx', '5xx', 'other']).toContain(sc);
    }
  });
});
