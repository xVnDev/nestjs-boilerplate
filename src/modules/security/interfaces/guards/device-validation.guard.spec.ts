/**
 * @file Unit tests for DeviceValidationGuard.
 */

import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { DeviceValidationGuard } from './device-validation.guard.js';
import type { DeviceTokenPort } from '../../domain/ports/device-token.port.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';

function contextWith(token?: string): ExecutionContext {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

function makeIssuer(verified: Record<string, unknown> | Error): TokenIssuer {
  return {
    verify: vi.fn(async () => {
      if (verified instanceof Error) throw verified;
      return verified;
    }),
    issueAccessToken: vi.fn(),
    issueRefreshToken: vi.fn(),
  } as unknown as TokenIssuer;
}

function makeDevices(
  isActive: boolean | (() => Promise<boolean>),
): DeviceTokenPort {
  return {
    register: vi.fn(),
    findByUser: vi.fn(),
    revoke: vi.fn(),
    isActive: vi.fn(async () =>
      typeof isActive === 'function' ? isActive() : isActive,
    ),
  };
}

describe('DeviceValidationGuard', () => {
  it('passes through requests without a bearer token', async () => {
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer(new Error('nope')),
    );
    expect(await guard.canActivate(contextWith())).toBe(true);
  });

  it('passes through unverifiable tokens (downstream JWT auth rejects)', async () => {
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer(new Error('bad token')),
    );
    expect(await guard.canActivate(contextWith('garbage'))).toBe(true);
  });

  it('allows an active registered device', async () => {
    const devices = makeDevices(true);
    const guard = new DeviceValidationGuard(
      devices,
      makeIssuer({ userId: 'u', sub: 'u', did: 'd1' }),
    );
    expect(await guard.canActivate(contextWith('tok'))).toBe(true);
    expect(devices.isActive).toHaveBeenCalledWith('u', 'd1');
  });

  it('rejects an unregistered device with 401', async () => {
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({ userId: 'u', sub: 'u', did: 'unknown' }),
    );
    await expect(guard.canActivate(contextWith('tok'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a revoked device with 401', async () => {
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({ userId: 'u', sub: 'u', did: 'revoked' }),
    );
    await expect(guard.canActivate(contextWith('tok'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('fails closed (401) when the device store errors', async () => {
    const guard = new DeviceValidationGuard(
      makeDevices(async () => {
        throw new Error('store down');
      }),
      makeIssuer({ userId: 'u', sub: 'u', did: 'd1' }),
    );
    await expect(guard.canActivate(contextWith('tok'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('allows legacy tokens without did while grace window is open', async () => {
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({ userId: 'u', sub: 'u', iat: Math.floor(Date.now() / 1000) }),
    );
    expect(await guard.canActivate(contextWith('tok'))).toBe(true);
  });

  it('rejects legacy tokens without did once grace window closes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000_000);
    const config = { get: () => 1000 } as any;
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({ userId: 'u', sub: 'u', iat: Math.floor(10_000_000 / 1000) }),
      config,
    );
    // within grace
    expect(await guard.canActivate(contextWith('tok'))).toBe(true);
    // advance beyond grace window
    vi.setSystemTime(10_000_000 + 5000);
    await expect(guard.canActivate(contextWith('tok'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    vi.useRealTimers();
  });

  it('rejects legacy tokens when grace window is zero', async () => {
    const config = { get: () => 0 } as any;
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({ userId: 'u', sub: 'u', iat: Math.floor(Date.now() / 1000) }),
      config,
    );
    await expect(guard.canActivate(contextWith('tok'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});

describe('DeviceValidationGuard legacy iat parsing', () => {
  it('handles string iat (seconds)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const config = { get: () => 5000 } as any;
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({
        userId: 'u',
        sub: 'u',
        iat: String(Math.floor(1_000_000 / 1000)),
      }),
      config,
    );
    expect(await guard.canActivate(contextWith('tok'))).toBe(true);
    vi.setSystemTime(1_000_000 + 10_000);
    await expect(guard.canActivate(contextWith('tok'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    vi.useRealTimers();
  });

  it('handles string iat in milliseconds', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const config = { get: () => 5000 } as any;
    const guard = new DeviceValidationGuard(
      makeDevices(false),
      makeIssuer({ userId: 'u', sub: 'u', iat: String(1_000_000) }),
      config,
    );
    expect(await guard.canActivate(contextWith('tok'))).toBe(true);
    vi.useRealTimers();
  });
});
