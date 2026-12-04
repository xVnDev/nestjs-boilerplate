/**
 * @file E2E: circuit-breaker degradation and recovery.
 */

import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startPostgres } from './support/postgres-container.js';
import {
  CIRCUIT_BREAKER_PORT,
  RESILIENCE_EXECUTOR,
} from '../src/modules/shared/ports/tokens.js';
import { InProcessCircuitBreakerAdapter } from '../src/modules/shared/infrastructure/resilience/in-process-circuit-breaker.adapter.js';
import {
  ResilienceExecutorAdapter,
  type ResilienceFallback,
} from '../src/modules/shared/adapters/resilience-executor.adapter.js';

@Controller('cb-test')
class CbTestController {
  public calls = 0;
  public constructor() {}

  @Get()
  async get() {
    this.calls += 1;
    if (this.calls <= 2) throw new Error('upstream down');
    return { source: 'live', calls: this.calls };
  }
}

@Module({
  controllers: [CbTestController],
})
class CbTestModule {}

describe('circuit breaker (e2e)', () => {
  let app: INestApplication;
  let container: any;
  let controller: CbTestController;
  let now = 0;

  beforeAll(async () => {
    const pg = await startPostgres();
    container = pg.container;
    process.env.DATABASE_URL = pg.url;
    process.env.NODE_ENV = 'test';

    const clock = { now: () => new Date(now) };
    const breaker = new InProcessCircuitBreakerAdapter({
      failureThreshold: 2,
      resetTimeoutMs: 100,
      halfOpenMaxCalls: 1,
      clock,
    });
    const fallback = {
      get: async () => ({ source: 'fallback', calls: 0 }),
    } as unknown as ResilienceFallback;
    const executor = new ResilienceExecutorAdapter(
      breaker,
      {
        failureThreshold: 2,
        resetTimeoutMs: 100,
        halfOpenMaxCalls: 1,
        enabled: true,
      },
      fallback,
      { now: () => new Date(now) },
    );

    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, CbTestModule],
    })
      .overrideProvider(RESILIENCE_EXECUTOR)
      .useValue(executor)
      .overrideProvider(CIRCUIT_BREAKER_PORT)
      .useValue(breaker)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
    controller = app.get(CbTestController);
  }, 120000);

  afterAll(async () => {
    if (app) await app.close();
    if (container) await container.stop();
  });

  it('serves fallback during OPEN and recovers to live data after HALF_OPEN success', async () => {
    const server = app.getHttpServer();
    const executor = app.get(RESILIENCE_EXECUTOR) as ResilienceExecutorAdapter;

    await expect(
      executor.execute(() => controller.get(), 'cb-test-route'),
    ).rejects.toThrow('upstream down');
    await expect(
      executor.execute(() => controller.get(), 'cb-test-route'),
    ).rejects.toThrow('upstream down');

    const openResponse = await executor.execute(
      () => controller.get(),
      'cb-test-route',
    );
    expect(openResponse).toEqual({ source: 'fallback', calls: 0 });

    now = 101;
    controller.calls = 2; // next call succeeds
    const recovered = await executor.execute(
      () => controller.get(),
      'cb-test-route',
    );
    expect(recovered.source).toBe('live');

    // app still healthy
    await request(server).get('/health').expect(200);
  });
});
