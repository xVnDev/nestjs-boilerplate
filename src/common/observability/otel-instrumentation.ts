/**
 * @file OpenTelemetry NodeSDK instrumentation and exporter wiring.
 */

import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import {
  AlwaysOnSampler,
  InMemorySpanExporter,
  ParentBasedSampler,
  SimpleSpanProcessor,
  TraceIdRatioBasedSampler,
  type SpanExporter,
} from '@opentelemetry/sdk-trace';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import type { ObservabilityConfig } from '../config/observability.config.js';

export interface OtelRuntime {
  sdk: NodeSDK;
  spanExporter: SpanExporter;
}

function createSampler(sampleRate: number) {
  if (sampleRate >= 1) {
    return new ParentBasedSampler({ root: new AlwaysOnSampler() });
  }
  if (sampleRate <= 0) {
    return new TraceIdRatioBasedSampler(0);
  }
  return new ParentBasedSampler({
    root: new TraceIdRatioBasedSampler(sampleRate),
  });
}

async function createSpanExporter(
  config: ObservabilityConfig,
): Promise<SpanExporter> {
  if (config.exporterType === 'otlp') {
    const { OTLPTraceExporter } =
      await import('@opentelemetry/exporter-trace-otlp-http');
    return new OTLPTraceExporter(
      config.otlpEndpoint ? { url: config.otlpEndpoint } : undefined,
    );
  }
  return new InMemorySpanExporter();
}

/**
 * Builds the OpenTelemetry NodeSDK runtime for the given config.
 *
 * @param config - Typed observability configuration.
 * @param spanExporterOverride - Optional exporter override for tests.
 * @returns NodeSDK and selected span exporter.
 */
export async function createOtelRuntime(
  config: ObservabilityConfig,
  spanExporterOverride?: SpanExporter,
): Promise<OtelRuntime> {
  const spanExporter =
    spanExporterOverride ?? (await createSpanExporter(config));
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: config.serviceName,
    }),
    sampler: createSampler(config.sampleRate),
    spanProcessors: [new SimpleSpanProcessor({ exporter: spanExporter })],
    instrumentations: [new HttpInstrumentation(), new PgInstrumentation()],
  });

  return { sdk, spanExporter };
}
