/**
 * @file Unit tests for MetricsController.
 */

import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MetricsController } from './metrics.controller.js';
import type { MetricsConfig } from '../config/metrics.config.js';

function makeReq(headers: Record<string, string> = {}): any {
  return { headers };
}

describe('MetricsController', () => {
  const baseConfig: MetricsConfig = {
    enabled: true,
    path: '/metrics',
    authHeader: 'x-metrics-token',
    authTokenEnvName: 'METRICS_AUTH_TOKEN',
    authToken: 'secret-token',
  };

  it('returns metrics when auth token matches', async () => {
    const registry = {
      metrics: vi.fn().mockResolvedValue('# HELP ok 1\n'),
    } as any;
    const controller = new MetricsController(registry, baseConfig);

    const result = await controller.getMetrics(
      makeReq({ 'x-metrics-token': 'secret-token' }),
    );

    expect(registry.metrics).toHaveBeenCalledTimes(1);
    expect(result).toContain('# HELP');
  });

  it('rejects missing/invalid auth token', async () => {
    const registry = { metrics: vi.fn().mockResolvedValue('') } as any;
    const controller = new MetricsController(registry, baseConfig);

    await expect(controller.getMetrics(makeReq())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      controller.getMetrics(makeReq({ 'x-metrics-token': 'wrong' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(registry.metrics).not.toHaveBeenCalled();
  });

  it('accepts auth token provided as an array header', async () => {
    const registry = { metrics: vi.fn().mockResolvedValue('ok') } as any;
    const controller = new MetricsController(registry, baseConfig);
    const req: any = { headers: { 'x-metrics-token': ['secret-token'] } };

    await expect(controller.getMetrics(req)).resolves.toBe('ok');
  });

  it('returns 404 when metrics are disabled', async () => {
    const registry = { metrics: vi.fn().mockResolvedValue('') } as any;
    const controller = new MetricsController(registry, {
      ...baseConfig,
      enabled: false,
    });

    await expect(
      controller.getMetrics(makeReq({ 'x-metrics-token': 'secret-token' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(registry.metrics).not.toHaveBeenCalled();
  });

  it('allows scrape when no auth token is configured', async () => {
    const registry = { metrics: vi.fn().mockResolvedValue('open') } as any;
    const controller = new MetricsController(registry, {
      ...baseConfig,
      authToken: undefined,
    });

    await expect(controller.getMetrics(makeReq())).resolves.toBe('open');
  });
});
