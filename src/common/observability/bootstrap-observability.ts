/**
 * @file OpenTelemetry bootstrap hook for the application process.
 *
 * P09-06a creates the integration point; later atomics register
 * instrumentations, exporters and shutdown flushing.
 */

import type { ObservabilityConfig } from '../config/observability.config.js';

/** Handle returned by observability bootstrap for lifecycle management. */
export interface ObservabilityBootstrapHandle {
  /** Flushes and shuts down observability providers. */
  shutdown: () => Promise<void>;
}

const noopHandle: ObservabilityBootstrapHandle = {
  shutdown: async () => undefined,
};

/**
 * Bootstraps OpenTelemetry for the current process.
 *
 * @param config - Typed observability configuration.
 * @returns A lifecycle handle; disabled mode returns a no-op handle.
 */
export function bootstrapObservability(
  config: ObservabilityConfig,
): ObservabilityBootstrapHandle {
  if (!config.enabled) {
    return noopHandle;
  }

  // P09-06b registers NodeSDK, instrumentations and exporters.
  // P09-06c wires shutdown flush into main.ts lifecycle hooks.
  return noopHandle;
}
