/**
 * @file Unit tests for the Docker healthcheck script (P10-01b).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore runtime .mjs script has no declaration file
const { healthcheck } = (await import('./docker-healthcheck.mjs')) as {
  healthcheck: (deps?: {
    port?: string;
    fetchImpl?: typeof fetch;
    logError?: (message: string) => void;
  }) => Promise<number>;
};

function response(status: number): Response {
  return { status } as Response;
}

function fetchReturning(status: number) {
  return vi.fn().mockResolvedValue(response(status));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('docker-healthcheck', () => {
  it('returns 0 and probes /health on the PORT env value', async () => {
    vi.stubEnv('PORT', '4100');
    const fetchImpl = fetchReturning(200);
    const logError = vi.fn();

    await expect(
      healthcheck({ fetchImpl: fetchImpl as unknown as typeof fetch, logError }),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:4100/health',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(logError).not.toHaveBeenCalled();
  });

  it('falls back to port 3000 and the global fetch by default', async () => {
    vi.stubEnv('PORT', undefined as unknown as string);
    const fetchImpl = fetchReturning(200);
    vi.stubGlobal('fetch', fetchImpl);

    await expect(healthcheck()).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/health',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('prefers an explicit port over the environment', async () => {
    vi.stubEnv('PORT', '9999');
    const fetchImpl = fetchReturning(200);

    await healthcheck({
      port: '4000',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      'http://127.0.0.1:4000/health',
      expect.any(Object),
    );
  });

  it('logs the status and returns 1 for a non-200 response', async () => {
    const logError = vi.fn();

    await expect(
      healthcheck({
        port: '3000',
        fetchImpl: fetchReturning(503) as unknown as typeof fetch,
        logError,
      }),
    ).resolves.toBe(1);

    expect(logError).toHaveBeenCalledWith('healthcheck failed: status 503');
  });

  it('returns 1 and logs the message when fetch throws an Error', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const logError = vi.fn();

    await expect(
      healthcheck({
        fetchImpl: fetchImpl as unknown as typeof fetch,
        logError,
      }),
    ).resolves.toBe(1);

    expect(logError).toHaveBeenCalledWith(
      'healthcheck failed: connect ECONNREFUSED',
    );
  });

  it('returns 1 and stringifies a non-Error rejection', async () => {
    const fetchImpl = vi.fn().mockRejectedValue('boom');
    const logError = vi.fn();

    await expect(
      healthcheck({
        fetchImpl: fetchImpl as unknown as typeof fetch,
        logError,
      }),
    ).resolves.toBe(1);

    expect(logError).toHaveBeenCalledWith('healthcheck failed: boom');
  });

  it('defaults to console.error when no logger is supplied', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      healthcheck({
        fetchImpl: fetchReturning(500) as unknown as typeof fetch,
      }),
    ).resolves.toBe(1);

    expect(consoleError).toHaveBeenCalledWith('healthcheck failed: status 500');
  });
});
