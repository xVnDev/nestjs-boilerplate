/**
 * @file Unit tests for main bootstrap wiring.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  createMock,
  bootstrapObservabilityMock,
  shutdownObservabilityMock,
  loadEnvMock,
} = vi.hoisted(() => ({
  createMock: vi.fn(),
  bootstrapObservabilityMock: vi.fn().mockResolvedValue(undefined),
  shutdownObservabilityMock: vi.fn().mockResolvedValue(undefined),
  loadEnvMock: vi.fn().mockReturnValue({ enabled: true }),
}));

vi.mock('@nestjs/core', () => ({
  NestFactory: { create: createMock },
}));

vi.mock('./common/observability/bootstrap-observability.js', () => ({
  bootstrapObservability: bootstrapObservabilityMock,
  shutdownObservability: shutdownObservabilityMock,
}));

vi.mock('./common/config/observability.config.js', () => ({
  loadObservabilityConfigFromEnv: loadEnvMock,
}));

vi.mock('./app.module.js', () => ({
  AppModule: class AppModule {},
  ObserveInstrument: class ObserveInstrument {},
}));

vi.mock('./common/config/openapi/setup-openapi.js', () => ({
  setupOpenApi: vi.fn(),
}));

describe('bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
  });

  function buildApp(configValues: Record<string, unknown>) {
    const configGet = vi.fn((key: string) => configValues[key]);
    const configService = { get: configGet };
    const logger = { log: vi.fn() };
    const cache = { get: vi.fn(), set: vi.fn() };
    const originalClose = vi.fn().mockResolvedValue(undefined);

    const app = {
      close: originalClose,
      enableShutdownHooks: vi.fn(),
      get: vi.fn((token: unknown) => {
        if ((token as { name?: string })?.name === 'ConfigService') {
          return configService;
        }
        if (typeof token === 'function') return logger;
        return cache;
      }),
      listen: vi.fn().mockResolvedValue(undefined),
      use: vi.fn(),
      useBodyParser: vi.fn(),
      useGlobalFilters: vi.fn(),
      useGlobalPipes: vi.fn(),
      useLogger: vi.fn(),
      useSecurityHeaders: vi.fn(),
    };

    return { app, configGet, originalClose };
  }

  it('boots the app, wires OTel shutdown, and listens', async () => {
    const { app, configGet, originalClose } = buildApp({
      'app.nodeEnv': 'production',
      'app.port': 4000,
      idempotency: { enabledRoutes: ['POST /test'], ttlSeconds: 60 },
      validationPipe: { whitelist: true },
    });
    createMock.mockResolvedValue(app);

    await import('./main.js');
    await new Promise((resolve) => setImmediate(resolve));

    expect(loadEnvMock).toHaveBeenCalledTimes(1);
    expect(bootstrapObservabilityMock).toHaveBeenCalledWith({ enabled: true });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(app.useLogger).toHaveBeenCalled();
    expect(app.useGlobalPipes).toHaveBeenCalledTimes(1);
    expect(app.useBodyParser).toHaveBeenCalledWith('json');
    expect(app.useBodyParser).toHaveBeenCalledWith('urlencoded', {
      extended: true,
    });
    expect(app.use).toHaveBeenCalledTimes(1);
    expect(app.useGlobalFilters).toHaveBeenCalledTimes(1);
    expect(app.useSecurityHeaders).toHaveBeenCalledWith({
      xFrameOptions: { action: 'deny' },
      strictTransportSecurity: true,
    });
    expect(app.enableShutdownHooks).toHaveBeenCalledTimes(1);
    expect(app.listen).toHaveBeenCalledWith(4000);
    expect(configGet).toHaveBeenCalledWith('idempotency');

    // close was wrapped by bootstrap to flush OTel
    await app.close();
    expect(shutdownObservabilityMock).toHaveBeenCalledTimes(1);
    expect(originalClose).toHaveBeenCalledTimes(1);
  });

  it('uses safe defaults when optional config is missing', async () => {
    const { app } = buildApp({
      'app.nodeEnv': 'development',
      'app.port': undefined,
      idempotency: undefined,
      validationPipe: { whitelist: true },
    });
    createMock.mockResolvedValue(app);

    await import('./main.js');
    await new Promise((resolve) => setImmediate(resolve));

    expect(app.use).not.toHaveBeenCalled();
    expect(app.useSecurityHeaders).toHaveBeenCalledWith({
      xFrameOptions: { action: 'deny' },
      strictTransportSecurity: false,
    });
    expect(app.listen).toHaveBeenCalledWith(3000);
  });
});
