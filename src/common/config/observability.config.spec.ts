/**
 * @file Unit tests for the observability config slice.
 */

import {
  ConfigModule as NestConfigModule,
  ConfigService,
} from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import {
  OBSERVABILITY_CONFIG,
  observabilityConfig,
  type ObservabilityConfig,
} from './observability.config.js';

describe('observabilityConfig', () => {
  it('returns typed values', () => {
    process.env.OTEL_SERVICE_NAME = 'nestjs-ddd-test';
    process.env.OTEL_ENABLED = 'true';
    process.env.OTEL_EXPORTER_TYPE = 'otlp';
    process.env.OTEL_SAMPLE_RATE = '0.5';
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = 'http://localhost:4318';

    const result = observabilityConfig() as ObservabilityConfig;
    expect(result.serviceName).toBe('nestjs-ddd-test');
    expect(result.enabled).toBe(true);
    expect(result.exporterType).toBe('otlp');
    expect(result.sampleRate).toBe(0.5);
    expect(result.otlpEndpoint).toBe('http://localhost:4318');
  });

  it('falls back to defaults when env is missing', () => {
    delete process.env.OTEL_SERVICE_NAME;
    delete process.env.OTEL_ENABLED;
    delete process.env.OTEL_EXPORTER_TYPE;
    delete process.env.OTEL_SAMPLE_RATE;
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

    const result = observabilityConfig() as ObservabilityConfig;
    expect(result.serviceName).toBe('nestjs-ddd');
    expect(result.enabled).toBe(false);
    expect(result.exporterType).toBe('none');
    expect(result.sampleRate).toBe(1);
    expect(result.otlpEndpoint).toBeUndefined();
  });

  it('falls back when OTEL_ENABLED is not a recognized boolean', () => {
    process.env.OTEL_ENABLED = 'yes';

    const result = observabilityConfig() as ObservabilityConfig;
    expect(result.enabled).toBe(false);
  });

  it('normalizes invalid sample rate and exporter type to safe defaults', () => {
    process.env.OTEL_SAMPLE_RATE = '2';
    (process.env as Record<string, string | undefined>).OTEL_EXPORTER_TYPE =
      'invalid';

    const result = observabilityConfig() as ObservabilityConfig;
    expect(result.sampleRate).toBe(1);
    expect(result.exporterType).toBe('none');
  });

  it('is injectable via as Provider', async () => {
    process.env.OTEL_SERVICE_NAME = 'svc';
    process.env.OTEL_ENABLED = 'false';
    const moduleRef = await Test.createTestingModule({
      imports: [
        NestConfigModule.forRoot({
          load: [observabilityConfig],
          isGlobal: true,
        }),
      ],
    }).compile();
    const configService = moduleRef.get(ConfigService);
    expect(configService.get('observability.serviceName')).toBe('svc');
    expect(OBSERVABILITY_CONFIG).toBeDefined();
  });

  it('does not expose endpoint values as secrets', () => {
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = 'http://collector:4318/v1/traces';
    const result = observabilityConfig() as ObservabilityConfig;
    expect(result.otlpEndpoint).not.toMatch(/password|secret|token/i);
  });
});
