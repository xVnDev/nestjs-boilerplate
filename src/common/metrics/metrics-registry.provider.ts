/**
 * @file Prometheus registry DI token and provider.
 */

import { Registry, collectDefaultMetrics } from 'prom-client';

/** DI token for the shared Prometheus registry. */
export const PROMETHEUS_REGISTRY = Symbol('PROMETHEUS_REGISTRY');

/**
 * Creates the singleton Prometheus registry for the application.
 *
 * @returns Configured Prometheus registry.
 */
export function createMetricsRegistry(): Registry {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  return registry;
}
