/**
 * @file Integration coverage for OpenTelemetry HTTP/DB spans and PII safety.
 */

import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { InMemorySpanExporter } from '@opentelemetry/sdk-trace';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadObservabilityConfigFromEnv } from '../src/common/config/observability.config.js';
import {
  bootstrapObservability,
  resetObservabilityForTests,
  shutdownObservability,
} from '../src/common/observability/bootstrap-observability.js';
import {
  canStartPostgres,
  startPostgres,
} from './support/postgres-container.js';

@Controller('otel-test')
class OtelTestController {
  constructor(private readonly dataSource: DataSource) {}

  @Get('db')
  async db(): Promise<{ value: number }> {
    const rows = await this.dataSource.query('SELECT 1 AS value');
    return { value: Number(rows[0]?.value ?? 0) };
  }
}

@Module({
  controllers: [OtelTestController],
})
class OtelTestModule {}

describe.skipIf(!canStartPostgres())(
  'OpenTelemetry spans (integration)',
  () => {
    let app: INestApplication;
    let container: Awaited<ReturnType<typeof startPostgres>>['container'];
    let exporter: InMemorySpanExporter;

    beforeAll(async () => {
      process.env.OTEL_ENABLED = 'true';
      process.env.OTEL_SERVICE_NAME = 'nestjs-ddd-otel-test';
      process.env.OTEL_EXPORTER_TYPE = 'none';
      process.env.OTEL_SAMPLE_RATE = '1';

      exporter = new InMemorySpanExporter();
      await resetObservabilityForTests();
      await bootstrapObservability(loadObservabilityConfigFromEnv(), exporter);

      const pg = await startPostgres();
      container = pg.container;
      process.env.DATABASE_URL = pg.url;
      process.env.NODE_ENV = 'test';

      const { AppModule } = await import('../src/app.module.js');
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule, OtelTestModule],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.init();
    }, 120000);

    afterAll(async () => {
      await app?.close().catch(() => undefined);
      await shutdownObservability().catch(() => undefined);
      if (container) await container.stop().catch(() => undefined);
    });

    it('emits HTTP and DB spans with service name and no PII', async () => {
      const piiEmail = 'sensitive.user@example.test';
      const piiPassword = 'SuperSecretPassword123!';
      const piiToken = 'Bearer top-secret-token-value';

      await request(app.getHttpServer())
        .get('/otel-test/db')
        .set('authorization', piiToken)
        .set('x-test-email', piiEmail)
        .set('x-test-password', piiPassword)
        .expect(200);

      await new Promise((resolve) => setTimeout(resolve, 500));

      const spans = exporter.getFinishedSpans();
      expect(spans.length).toBeGreaterThan(0);

      const httpSpan = spans.find((span) => {
        const attrs = span.attributes as Record<string, unknown>;
        const serialized = JSON.stringify(attrs);
        return (
          span.name.includes('/otel-test/db') ||
          serialized.includes('/otel-test/db') ||
          span.name === 'GET'
        );
      });
      const dbSpan = spans.find((span) => {
        const attrs = span.attributes as Record<string, unknown>;
        const serialized = JSON.stringify(attrs).toLowerCase();
        return (
          serialized.includes('select 1') ||
          attrs['db.system'] === 'postgresql' ||
          attrs['db.system.name'] === 'postgresql'
        );
      });

      expect(httpSpan).toBeDefined();
      expect(dbSpan).toBeDefined();

      for (const span of spans) {
        expect(span.resource.attributes['service.name']).toBe(
          'nestjs-ddd-otel-test',
        );
        const serialized = JSON.stringify({
          name: span.name,
          attributes: span.attributes,
          events: span.events,
        });
        expect(serialized).not.toContain(piiEmail);
        expect(serialized).not.toContain(piiPassword);
        expect(serialized).not.toContain('top-secret-token-value');
      }
    });
  },
);
