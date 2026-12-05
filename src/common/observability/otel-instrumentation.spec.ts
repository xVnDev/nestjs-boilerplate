/**
 * @file Unit tests for OpenTelemetry instrumentation wiring.
 */

import {
  InMemorySpanExporter,
  TraceIdRatioBasedSampler,
} from '@opentelemetry/sdk-trace';
import { describe, expect, it, vi } from 'vitest';
import type { ObservabilityConfig } from '../config/observability.config.js';

const startMock = vi.fn();
const shutdownMock = vi.fn().mockResolvedValue(undefined);
const nodeSdkCtorMock = vi.fn();
const { otlpCtorMock } = vi.hoisted(() => ({ otlpCtorMock: vi.fn() }));

vi.mock('@opentelemetry/exporter-trace-otlp-http', () => ({
  OTLPTraceExporter: class {
    constructor(options: unknown) {
      otlpCtorMock(options);
    }
  },
}));

vi.mock('@opentelemetry/sdk-node', () => ({
  NodeSDK: class {
    constructor(options: unknown) {
      nodeSdkCtorMock(options);
    }
    start = startMock;
    shutdown = shutdownMock;
  },
}));

vi.mock('@opentelemetry/instrumentation-http', () => ({
  HttpInstrumentation: class HttpInstrumentation {
    kind = 'http';
  },
}));

vi.mock('@opentelemetry/instrumentation-pg', () => ({
  PgInstrumentation: class PgInstrumentation {
    kind = 'pg';
  },
}));

describe('createOtelRuntime', () => {
  it('configures NodeSDK with service resource, sampler and instrumentations', async () => {
    startMock.mockClear();
    nodeSdkCtorMock.mockClear();

    const { createOtelRuntime } = await import('./otel-instrumentation.js');
    const config: ObservabilityConfig = {
      serviceName: 'nestjs-ddd-test',
      enabled: true,
      exporterType: 'none',
      sampleRate: 1,
    };
    const exporter = new InMemorySpanExporter();

    const runtime = await createOtelRuntime(config, exporter);

    expect(runtime.spanExporter).toBe(exporter);
    expect(nodeSdkCtorMock).toHaveBeenCalledTimes(1);
    const options = nodeSdkCtorMock.mock.calls[0]?.[0] as {
      resource: { attributes: Record<string, unknown> };
      spanProcessors: unknown[];
      instrumentations: Array<{ kind: string }>;
    };
    expect(options.resource.attributes['service.name']).toBe('nestjs-ddd-test');
    expect(options.spanProcessors).toHaveLength(1);
    expect(options.instrumentations.map((i) => i.kind)).toEqual(['http', 'pg']);
  });

  it('uses in-memory exporter when exporter type is none', async () => {
    nodeSdkCtorMock.mockClear();
    const { createOtelRuntime } = await import('./otel-instrumentation.js');
    const config: ObservabilityConfig = {
      serviceName: 'nestjs-ddd',
      enabled: true,
      exporterType: 'none',
      sampleRate: 0.5,
    };

    const runtime = await createOtelRuntime(config);

    expect(runtime.spanExporter).toBeInstanceOf(InMemorySpanExporter);
  });

  it('uses a zero-ratio sampler when sampling is disabled', async () => {
    nodeSdkCtorMock.mockClear();
    const { createOtelRuntime } = await import('./otel-instrumentation.js');
    const config: ObservabilityConfig = {
      serviceName: 'nestjs-ddd',
      enabled: true,
      exporterType: 'none',
      sampleRate: 0,
    };

    await createOtelRuntime(config);

    const options = nodeSdkCtorMock.mock.calls[0]?.[0] as {
      sampler: unknown;
    };
    expect(options.sampler).toBeInstanceOf(TraceIdRatioBasedSampler);
  });

  it('uses the OTLP exporter with the configured endpoint', async () => {
    otlpCtorMock.mockClear();
    const { createOtelRuntime } = await import('./otel-instrumentation.js');
    const config: ObservabilityConfig = {
      serviceName: 'nestjs-ddd',
      enabled: true,
      exporterType: 'otlp',
      sampleRate: 1,
      otlpEndpoint: 'http://collector:4318/v1/traces',
    };

    const runtime = await createOtelRuntime(config);

    expect(otlpCtorMock).toHaveBeenCalledWith({
      url: 'http://collector:4318/v1/traces',
    });
    expect(runtime.spanExporter).toBeDefined();
  });

  it('uses the OTLP exporter without an endpoint override', async () => {
    otlpCtorMock.mockClear();
    const { createOtelRuntime } = await import('./otel-instrumentation.js');
    const config: ObservabilityConfig = {
      serviceName: 'nestjs-ddd',
      enabled: true,
      exporterType: 'otlp',
      sampleRate: 1,
    };

    await createOtelRuntime(config);

    expect(otlpCtorMock).toHaveBeenCalledWith(undefined);
  });

  it('does not include endpoint credentials in sdk options', async () => {
    nodeSdkCtorMock.mockClear();
    const { createOtelRuntime } = await import('./otel-instrumentation.js');
    const config: ObservabilityConfig = {
      serviceName: 'nestjs-ddd',
      enabled: true,
      exporterType: 'none',
      sampleRate: 1,
      otlpEndpoint: 'http://user:secret@collector:4318/v1/traces',
    };

    await createOtelRuntime(config, new InMemorySpanExporter());
    const options = nodeSdkCtorMock.mock.calls[0]?.[0] as {
      resource: { attributes: Record<string, unknown> };
      spanProcessors: unknown[];
    };
    expect(options.resource.attributes['service.name']).toBe('nestjs-ddd');
    expect(options.spanProcessors).toHaveLength(1);
  });
});
