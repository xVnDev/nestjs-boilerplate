/**
 * @file Typed observability configuration slice registered via registerAs.
 */

import { registerAs } from '@nestjs/config';
// process.env is read as a generic record for bootstrap-time access.

/** Supported OTel exporter modes. */
export type ObservabilityExporterType = 'otlp' | 'none';

/** Typed shape of the observability configuration slice. */
export interface ObservabilityConfig {
  /** OpenTelemetry service name reported in resource attributes. */
  serviceName: string;
  /** Whether observability bootstrapping is enabled. */
  enabled: boolean;
  /** Trace exporter selection. */
  exporterType: ObservabilityExporterType;
  /** Trace sampling ratio in the range [0, 1]. */
  sampleRate: number;
  /** OTLP endpoint used when exporterType is otlp. */
  otlpEndpoint?: string;
}

function readBoolean(envValue: unknown, fallback: boolean): boolean {
  if (typeof envValue !== 'string') return fallback;
  const normalized = envValue.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

function readSampleRate(envValue: unknown, fallback: number): number {
  const parsed = Number(envValue);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return fallback;
  return parsed;
}

function readObservabilityConfig(
  env: Record<string, unknown>,
): ObservabilityConfig {
  const exporterTypeRaw =
    typeof env.OTEL_EXPORTER_TYPE === 'string'
      ? env.OTEL_EXPORTER_TYPE.trim().toLowerCase()
      : '';
  const exporterType: ObservabilityExporterType =
    exporterTypeRaw === 'otlp' ? 'otlp' : 'none';
  const serviceName =
    typeof env.OTEL_SERVICE_NAME === 'string' &&
    env.OTEL_SERVICE_NAME.trim().length > 0
      ? env.OTEL_SERVICE_NAME.trim()
      : 'nestjs-ddd';
  const otlpEndpoint =
    typeof env.OTEL_EXPORTER_OTLP_ENDPOINT === 'string' &&
    env.OTEL_EXPORTER_OTLP_ENDPOINT.trim().length > 0
      ? env.OTEL_EXPORTER_OTLP_ENDPOINT.trim()
      : undefined;

  return {
    serviceName,
    enabled: readBoolean(env.OTEL_ENABLED, false),
    exporterType,
    sampleRate: readSampleRate(env.OTEL_SAMPLE_RATE, 1),
    otlpEndpoint,
  };
}

/**
 * Reads observability config from process environment for bootstrap.
 *
 * @returns Observability config for early process bootstrap.
 */
export function loadObservabilityConfigFromEnv(): ObservabilityConfig {
  return readObservabilityConfig(
    process.env as unknown as Record<string, unknown>,
  );
}

/**
 * Typed observability configuration slice.
 *
 * @returns The observability config values derived from the environment.
 */
export const observabilityConfig = registerAs<ObservabilityConfig>(
  'observability',
  () => loadObservabilityConfigFromEnv(),
);

/** DI token under which the observability config slice is registered. */
export const OBSERVABILITY_CONFIG = observabilityConfig.KEY;

export type ObservabilityConfigType = ReturnType<typeof observabilityConfig>;
