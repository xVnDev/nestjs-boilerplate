/**
 * @file Unit tests for OpenTelemetry bootstrap lifecycle.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ObservabilityConfig } from '../config/observability.config.js';

const startMock = vi.fn();
const shutdownMock = vi.fn().mockResolvedValue(undefined);
const createOtelRuntimeMock = vi.fn();

vi.mock('./otel-instrumentation.js', () => ({
  createOtelRuntime: createOtelRuntimeMock,
}));

const enabledConfig: ObservabilityConfig = {
  serviceName: 'nestjs-ddd-test',
  enabled: true,
  exporterType: 'none',
  sampleRate: 1,
};

const disabledConfig: ObservabilityConfig = {
  ...enabledConfig,
  enabled: false,
};

describe('bootstrapObservability', () => {
  afterEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  async function loadModule() {
    return import('./bootstrap-observability.js');
  }

  it('returns a no-op handle when disabled', async () => {
    const mod = await loadModule();

    const handle = await mod.bootstrapObservability(disabledConfig);

    expect(createOtelRuntimeMock).not.toHaveBeenCalled();
    expect(startMock).not.toHaveBeenCalled();
    await expect(handle.shutdown()).resolves.toBeUndefined();
    await expect(mod.shutdownObservability()).resolves.toBeUndefined();
    expect(shutdownMock).not.toHaveBeenCalled();
    expect(mod.getActiveSpanExporter()).toBeUndefined();
  });

  it('starts the SDK once and flushes on shutdown', async () => {
    const exporter = { export: vi.fn() };
    createOtelRuntimeMock.mockResolvedValue({
      sdk: { start: startMock, shutdown: shutdownMock },
      spanExporter: exporter,
    });
    const mod = await loadModule();

    const handle = await mod.bootstrapObservability(
      enabledConfig,
      exporter as never,
    );

    expect(createOtelRuntimeMock).toHaveBeenCalledWith(enabledConfig, exporter);
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(mod.getActiveSpanExporter()).toBe(exporter);

    await handle.shutdown();
    await handle.shutdown();
    await mod.shutdownObservability();

    expect(shutdownMock).toHaveBeenCalledTimes(1);
    expect(mod.getActiveSpanExporter()).toBeUndefined();
  });

  it('reuses the active runtime while it is running', async () => {
    const exporter = { export: vi.fn() };
    createOtelRuntimeMock.mockResolvedValue({
      sdk: { start: startMock, shutdown: shutdownMock },
      spanExporter: exporter,
    });
    const mod = await loadModule();

    const first = await mod.bootstrapObservability(enabledConfig);
    const second = await mod.bootstrapObservability(enabledConfig);

    expect(second).toBe(first);
    expect(createOtelRuntimeMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalledTimes(1);

    await mod.resetObservabilityForTests();
    expect(shutdownMock).toHaveBeenCalledTimes(1);
  });

  it('can bootstrap again after reset', async () => {
    const exporterA = { name: 'a' };
    const exporterB = { name: 'b' };
    createOtelRuntimeMock
      .mockResolvedValueOnce({
        sdk: { start: startMock, shutdown: shutdownMock },
        spanExporter: exporterA,
      })
      .mockResolvedValueOnce({
        sdk: { start: startMock, shutdown: shutdownMock },
        spanExporter: exporterB,
      });
    const mod = await loadModule();

    await mod.bootstrapObservability(enabledConfig);
    expect(mod.getActiveSpanExporter()).toBe(exporterA);

    await mod.resetObservabilityForTests();
    expect(mod.getActiveSpanExporter()).toBeUndefined();

    await mod.bootstrapObservability(enabledConfig);
    expect(mod.getActiveSpanExporter()).toBe(exporterB);
    expect(createOtelRuntimeMock).toHaveBeenCalledTimes(2);

    await mod.shutdownObservability();
  });
});
