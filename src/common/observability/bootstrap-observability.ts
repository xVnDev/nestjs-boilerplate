/**
 * @file OpenTelemetry bootstrap hook for the application process.
 */

import type { ObservabilityConfig } from '../config/observability.config.js';
import { createOtelRuntime } from './otel-instrumentation.js';

/** Handle returned by observability bootstrap for lifecycle management. */
export interface ObservabilityBootstrapHandle {
  /** Flushes and shuts down observability providers. */
  shutdown: () => Promise<void>;
}

const noopHandle: ObservabilityBootstrapHandle = {
  shutdown: async () => undefined,
};

let activeHandle: ObservabilityBootstrapHandle = noopHandle;

/**
 * Bootstraps OpenTelemetry for the current process.
 *
 * @param config - Typed observability configuration.
 * @returns A lifecycle handle; disabled mode returns a no-op handle.
 */
export async function bootstrapObservability(
  config: ObservabilityConfig,
): Promise<ObservabilityBootstrapHandle> {
  if (!config.enabled) {
    activeHandle = noopHandle;
    return noopHandle;
  }

  const runtime = await createOtelRuntime(config);
  runtime.sdk.start();

  let stopped = false;
  activeHandle = {
    shutdown: async () => {
      if (stopped) return;
      stopped = true;
      await runtime.sdk.shutdown();
    },
  };
  return activeHandle;
}

/**
 * Shuts down the active observability runtime, if any.
 */
export async function shutdownObservability(): Promise<void> {
  await activeHandle.shutdown();
}
