/**
 * @file Unit tests for MetricsModule registry wiring.
 */

import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { Registry } from 'prom-client';
import { MetricsModule } from './metrics.module.js';
import { PROMETHEUS_REGISTRY } from './metrics-registry.provider.js';

describe('MetricsModule', () => {
  it('provides a singleton Prometheus registry', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MetricsModule],
    }).compile();

    const registryA = moduleRef.get<Registry>(PROMETHEUS_REGISTRY);
    const registryB = moduleRef.get<Registry>(PROMETHEUS_REGISTRY);

    expect(registryA).toBeInstanceOf(Registry);
    expect(registryA).toBe(registryB);
  });

  it('collects default metrics via registry methods', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [MetricsModule],
    }).compile();

    const registry = moduleRef.get<Registry>(PROMETHEUS_REGISTRY);
    const metricsSpy = vi.spyOn(registry, 'metrics');
    const metrics = await registry.metrics();

    expect(metricsSpy).toHaveBeenCalledTimes(1);
    expect(metrics).toContain('process_cpu_user_seconds_total');
  });
});
