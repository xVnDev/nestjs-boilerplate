/**
 * @file Prometheus metrics collectors for hardening/observability events.
 */

import { Inject, Injectable } from '@nestjs/common';
import { Counter, Histogram, Registry } from 'prom-client';
import { PROMETHEUS_REGISTRY } from './metrics-registry.provider.js';
import {
  METRIC_CIRCUIT_BREAKER_TRANSITIONS_TOTAL,
  METRIC_FIELD_ENCRYPTION_OPERATIONS_TOTAL,
  METRIC_HTTP_REQUEST_DURATION_SECONDS,
  METRIC_KEY_ROTATION_OPERATIONS_TOTAL,
  METRIC_RATE_LIMIT_REJECTIONS_TOTAL,
  normalizeBoundedLabel,
  normalizeHttpMethod,
  normalizeRouteTemplate,
  normalizeStatusClass,
} from './metric-names.js';

const CB_STATES = ['CLOSED', 'OPEN', 'HALF_OPEN'] as const;
const ENCRYPTION_OPS = ['encrypt', 'decrypt', 'rotate'] as const;
const KEY_ROTATION_OPS = ['rotate'] as const;
const KEY_ROTATION_RESULTS = ['success', 'failure'] as const;

@Injectable()
export class MetricsService {
  private readonly httpRequestDuration: Histogram<string>;
  private readonly rateLimitRejections: Counter<string>;
  private readonly circuitBreakerTransitions: Counter<string>;
  private readonly keyRotationOperations: Counter<string>;
  private readonly fieldEncryptionOperations: Counter<string>;

  constructor(@Inject(PROMETHEUS_REGISTRY) registry: Registry) {
    this.httpRequestDuration = this.getOrCreateHistogram(registry, {
      name: METRIC_HTTP_REQUEST_DURATION_SECONDS,
      help: 'HTTP server request duration in seconds.',
      labelNames: ['method', 'route', 'status_class'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    });
    this.rateLimitRejections = this.getOrCreateCounter(registry, {
      name: METRIC_RATE_LIMIT_REJECTIONS_TOTAL,
      help: 'Total rejected requests due to rate limiting.',
      labelNames: ['route'],
    });
    this.circuitBreakerTransitions = this.getOrCreateCounter(registry, {
      name: METRIC_CIRCUIT_BREAKER_TRANSITIONS_TOTAL,
      help: 'Circuit breaker state transitions.',
      labelNames: ['key', 'from', 'to'],
    });
    this.keyRotationOperations = this.getOrCreateCounter(registry, {
      name: METRIC_KEY_ROTATION_OPERATIONS_TOTAL,
      help: 'Key rotation operations.',
      labelNames: ['operation', 'result'],
    });
    this.fieldEncryptionOperations = this.getOrCreateCounter(registry, {
      name: METRIC_FIELD_ENCRYPTION_OPERATIONS_TOTAL,
      help: 'Field encryption operations.',
      labelNames: ['operation'],
    });
  }

  observeHttpRequest(input: {
    method: unknown;
    route: unknown;
    statusCode: unknown;
    durationSeconds: number;
  }): void {
    this.httpRequestDuration.observe(
      {
        method: normalizeHttpMethod(input.method),
        route: normalizeRouteTemplate(input.route),
        status_class: normalizeStatusClass(input.statusCode),
      },
      Number.isFinite(input.durationSeconds) && input.durationSeconds >= 0
        ? input.durationSeconds
        : 0,
    );
  }

  recordRateLimitRejection(route: unknown): void {
    this.rateLimitRejections.inc({ route: normalizeRouteTemplate(route) });
  }

  recordCircuitBreakerTransition(input: {
    key: unknown;
    previous: unknown;
    current: unknown;
  }): void {
    const key = this.normalizeBreakerKey(input.key);
    const from = normalizeBoundedLabel(input.previous, CB_STATES, 'CLOSED');
    const to = normalizeBoundedLabel(input.current, CB_STATES, 'OPEN');
    this.circuitBreakerTransitions.inc({ key, from, to });
  }

  recordKeyRotation(operation: unknown, result: unknown): void {
    this.keyRotationOperations.inc({
      operation: normalizeBoundedLabel(operation, KEY_ROTATION_OPS, 'rotate'),
      result: normalizeBoundedLabel(result, KEY_ROTATION_RESULTS, 'failure'),
    });
  }

  recordFieldEncryptionOperation(operation: unknown): void {
    this.fieldEncryptionOperations.inc({
      operation: normalizeBoundedLabel(operation, ENCRYPTION_OPS, 'encrypt'),
    });
  }

  private normalizeBreakerKey(key: unknown): string {
    if (typeof key !== 'string' || key.trim().length === 0) return 'unknown';
    // Keep only a bounded prefix (no ids/emails/urls with user data).
    const prefix = (key.split(':')[0] || '').trim().toLowerCase();
    if (!prefix) return 'unknown';
    return /^[a-z0-9_-]{1,40}$/.test(prefix) ? prefix : 'other';
  }

  private getOrCreateCounter(
    registry: Registry,
    config: { name: string; help: string; labelNames: readonly string[] },
  ): Counter<string> {
    const existing = registry.getSingleMetric(config.name);
    if (existing) return existing as Counter<string>;
    return new Counter({ ...config, registers: [registry] });
  }

  private getOrCreateHistogram(
    registry: Registry,
    config: {
      name: string;
      help: string;
      labelNames: readonly string[];
      buckets: number[];
    },
  ): Histogram<string> {
    const existing = registry.getSingleMetric(config.name);
    if (existing) return existing as Histogram<string>;
    return new Histogram({ ...config, registers: [registry] });
  }
}
