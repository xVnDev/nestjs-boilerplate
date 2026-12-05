/**
 * @file Unit tests for hardening metrics collectors.
 */

import { Counter, Histogram, Registry } from 'prom-client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetricsService } from './metrics.service.js';
import {
  METRIC_CIRCUIT_BREAKER_TRANSITIONS_TOTAL,
  METRIC_FIELD_ENCRYPTION_OPERATIONS_TOTAL,
  METRIC_HTTP_REQUEST_DURATION_SECONDS,
  METRIC_KEY_ROTATION_OPERATIONS_TOTAL,
  METRIC_RATE_LIMIT_REJECTIONS_TOTAL,
  normalizeHttpMethod,
  normalizeRouteTemplate,
  normalizeStatusClass,
} from './metric-names.js';

describe('MetricsService', () => {
  let registry: Registry;
  let service: MetricsService;

  beforeEach(() => {
    registry = new Registry();
    service = new MetricsService(registry);
  });

  it('observes HTTP requests with bounded labels', () => {
    const metric = registry.getSingleMetric(
      METRIC_HTTP_REQUEST_DURATION_SECONDS,
    ) as any;
    const observe = vi.spyOn(metric, 'observe');

    service.observeHttpRequest({
      method: 'POST',
      route: '/users/550e8400-e29b-41d4-a716-446655440000',
      statusCode: 201,
      durationSeconds: 0.01,
    });

    expect(observe).toHaveBeenCalledWith(
      {
        method: 'POST',
        route: '/users/:id',
        status_class: '2xx',
      },
      0.01,
    );
  });

  it('normalizes HTTP label helpers', () => {
    expect(normalizeHttpMethod('get')).toBe('GET');
    expect(normalizeHttpMethod('TRACE')).toBe('OTHER');
    expect(normalizeStatusClass(503)).toBe('5xx');
    expect(normalizeStatusClass('bad')).toBe('other');
    expect(normalizeRouteTemplate('/users/42?x=1')).toBe('/users/:id');
    expect(normalizeRouteTemplate('users/42')).toBe('/users/:id');
    expect(normalizeRouteTemplate('?only=query')).toBe('unmatched');
    expect(normalizeRouteTemplate('   ')).toBe('unmatched');
  });

  it('records rate-limit rejections with route templates only', () => {
    const metric = registry.getSingleMetric(
      METRIC_RATE_LIMIT_REJECTIONS_TOTAL,
    ) as any;
    const inc = vi.spyOn(metric, 'inc');

    service.recordRateLimitRejection('/auth/login/user@example.com');

    expect(inc).toHaveBeenCalledWith({ route: '/auth/login/user@example.com' });
  });

  it('records breaker transitions with bounded key and states', () => {
    const metric = registry.getSingleMetric(
      METRIC_CIRCUIT_BREAKER_TRANSITIONS_TOTAL,
    ) as any;
    const inc = vi.spyOn(metric, 'inc');

    service.recordCircuitBreakerTransition({
      key: 'google:user@example.com',
      previous: 'CLOSED',
      current: 'OPEN',
    });
    service.recordCircuitBreakerTransition({
      key: '',
      previous: 'UNKNOWN',
      current: 'HALF_OPEN',
    });
    service.recordCircuitBreakerTransition({
      key: 'bad key!',
      previous: 'OPEN',
      current: 'CLOSED',
    });
    service.recordCircuitBreakerTransition({
      key: ':missing-prefix',
      previous: 'OPEN',
      current: 'CLOSED',
    });

    expect(inc).toHaveBeenNthCalledWith(1, {
      key: 'google',
      from: 'CLOSED',
      to: 'OPEN',
    });
    expect(inc).toHaveBeenNthCalledWith(2, {
      key: 'unknown',
      from: 'CLOSED',
      to: 'HALF_OPEN',
    });
    expect(inc).toHaveBeenNthCalledWith(3, {
      key: 'other',
      from: 'OPEN',
      to: 'CLOSED',
    });
    expect(inc).toHaveBeenNthCalledWith(4, {
      key: 'unknown',
      from: 'OPEN',
      to: 'CLOSED',
    });
  });

  it('records key rotation and field encryption operations', () => {
    const keyMetric = registry.getSingleMetric(
      METRIC_KEY_ROTATION_OPERATIONS_TOTAL,
    ) as any;
    const encMetric = registry.getSingleMetric(
      METRIC_FIELD_ENCRYPTION_OPERATIONS_TOTAL,
    ) as any;
    const keyInc = vi.spyOn(keyMetric, 'inc');
    const encInc = vi.spyOn(encMetric, 'inc');

    service.recordKeyRotation('rotate', 'success');
    service.recordKeyRotation('bad', 'bad');
    service.recordFieldEncryptionOperation('decrypt');
    service.recordFieldEncryptionOperation('bad');

    expect(keyInc).toHaveBeenNthCalledWith(1, {
      operation: 'rotate',
      result: 'success',
    });
    expect(keyInc).toHaveBeenNthCalledWith(2, {
      operation: 'rotate',
      result: 'failure',
    });
    expect(encInc).toHaveBeenNthCalledWith(1, { operation: 'decrypt' });
    expect(encInc).toHaveBeenNthCalledWith(2, { operation: 'encrypt' });
  });

  it('reuses collectors when registry already has the metric names', () => {
    const existing = new Registry();
    const counter = new Counter({
      name: METRIC_RATE_LIMIT_REJECTIONS_TOTAL,
      help: 'existing',
      labelNames: ['route'],
      registers: [existing],
    });
    const histogram = new Histogram({
      name: METRIC_HTTP_REQUEST_DURATION_SECONDS,
      help: 'existing',
      labelNames: ['method', 'route', 'status_class'],
      buckets: [0.1],
      registers: [existing],
    });
    const inc = vi.spyOn(counter, 'inc');
    const observe = vi.spyOn(histogram, 'observe');
    const service2 = new MetricsService(existing);

    service2.recordRateLimitRejection('/health');
    service2.observeHttpRequest({
      method: 'GET',
      route: '/health',
      statusCode: 200,
      durationSeconds: 0.01,
    });

    expect(inc).toHaveBeenCalledWith({ route: '/health' });
    expect(observe).toHaveBeenCalled();
  });

  it('guards non-finite HTTP durations', () => {
    const metric = registry.getSingleMetric(
      METRIC_HTTP_REQUEST_DURATION_SECONDS,
    ) as any;
    const observe = vi.spyOn(metric, 'observe');

    service.observeHttpRequest({
      method: undefined,
      route: undefined,
      statusCode: undefined,
      durationSeconds: Number.NaN,
    });

    expect(observe).toHaveBeenCalledWith(
      { method: 'OTHER', route: 'unmatched', status_class: 'other' },
      0,
    );
  });

  it('keeps route label values bounded (no raw ids/uuids)', () => {
    const samples = [
      '/users/123',
      '/users/550e8400-e29b-41d4-a716-446655440000',
      '/v1/orders/42/items/99',
      '/metrics-test/ping',
    ];

    for (const sample of samples) {
      const normalized = normalizeRouteTemplate(sample);
      expect(normalized).not.toMatch(/\/\d{2,}(?=\/|$)/);
      expect(normalized).not.toMatch(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i,
      );
      expect(normalized.startsWith('/') || normalized === 'unmatched').toBe(
        true,
      );
    }
  });
});
