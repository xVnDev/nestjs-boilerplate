/**
 * @file E2E coverage for OpenTelemetry bootstrap and shutdown flush wiring.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadObservabilityConfigFromEnv } from '../src/common/config/observability.config.js';
import {
  bootstrapObservability,
  shutdownObservability,
} from '../src/common/observability/bootstrap-observability.js';

const { startMock, shutdownMock, createOtelRuntimeMock } = vi.hoisted(() => {
  const startMock = vi.fn();
  const shutdownMock = vi.fn().mockResolvedValue(undefined);
  return {
    startMock,
    shutdownMock,
    createOtelRuntimeMock: vi.fn().mockResolvedValue({
      sdk: {
        start: startMock,
        shutdown: shutdownMock,
      },
      spanExporter: {},
    }),
  };
});

vi.mock('../src/common/observability/otel-instrumentation.js', () => ({
  createOtelRuntime: createOtelRuntimeMock,
}));

describe('Observability bootstrap (e2e)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('is a no-op when disabled', async () => {
    startMock.mockClear();
    shutdownMock.mockClear();
    process.env.OTEL_ENABLED = 'false';

    const handle = await bootstrapObservability(
      loadObservabilityConfigFromEnv(),
    );

    expect(startMock).not.toHaveBeenCalled();
    await handle.shutdown();
    expect(shutdownMock).not.toHaveBeenCalled();
  });

  it('starts SDK once and flushes on shutdown', async () => {
    startMock.mockClear();
    shutdownMock.mockClear();
    process.env.OTEL_ENABLED = 'true';
    process.env.OTEL_SERVICE_NAME = 'nestjs-ddd-test';
    process.env.OTEL_EXPORTER_TYPE = 'none';
    process.env.OTEL_SAMPLE_RATE = '1';

    const handle = await bootstrapObservability(
      loadObservabilityConfigFromEnv(),
    );
    expect(startMock).toHaveBeenCalledTimes(1);

    await handle.shutdown();
    await shutdownObservability();
    expect(shutdownMock).toHaveBeenCalledTimes(1);
  });
});
