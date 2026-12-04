/**
 * @file OpenTelemetry bootstrap hook for the application process.
 */

import type { SpanExporter } from '@opentelemetry/sdk-trace';
import type { ObservabilityConfig } from '../config/observability.config.js';
import { createOtelRuntime, type OtelRuntime } from './otel-instrumentation.js';

/** Handle returned by observability bootstrap for lifecycle management. */
export interface ObservabilityBootstrapHandle {
  /** Flushes and shuts down observability providers. */
  shutdown: () => Promise<void>;
}

const noopHandle: ObservabilityBootstrapHandle = {
  shutdown: async () => undefined,
};

let activeHandle: ObservabilityBootstrapHandle = noopHandle;
let activeRuntime: OtelRuntime | undefined;

/**
 * Bootstraps OpenTelemetry for the current process.
 *
 * @param config - Typed observability configuration.
 * @returns A lifecycle handle; disabled mode returns a no-op handle.
 */
export async function bootstrapObservability(
  config: ObservabilityConfig,
  spanExporterOverride?: SpanExporter,
): Promise<ObservabilityBootstrapHandle> {
  if (activeRuntime) {
    return activeHandle;
  }

  if (!config.enabled) {
    activeHandle = noopHandle;
    return noopHandle;
  }

  const runtime = await createOtelRuntime(config, spanExporterOverride);
  runtime.sdk.start();
  activeRuntime = runtime;

  let stopped = false;
  activeHandle = {
    shutdown: async () => {
      if (stopped) return;
      stopped = true;
      await runtime.sdk.shutdown();
      activeRuntime = undefined;
      activeHandle = noopHandle;
    },
  };
  return activeHandle;
}

/**
 * Returns the active span exporter when observability is enabled.
 */
export function getActiveSpanExporter(): SpanExporter | undefined {
  return activeRuntime?.spanExporter;
}

/**
 * Shuts down the active observability runtime, if any.
 */
export async function shutdownObservability(): Promise<void> {
  await activeHandle.shutdown();
  activeRuntime = undefined;
  activeHandle = noopHandle;
}

/**
 * Resets observability state for tests.
 */
export async function resetObservabilityForTests(): Promise<void> {
  await shutdownObservability();
}
