/**
 * @file Unit tests for CredentialVerifier.
 */

import { describe, expect, it, vi } from 'vitest';
import { CredentialVerifier } from './credential-verifier.js';

describe('CredentialVerifier', () => {
  it('verifies known user with real hash', async () => {
    const hasher = {
      verify: vi.fn().mockResolvedValue(true),
      hash: vi.fn(),
      needsRehash: vi.fn(),
    };
    const v = new CredentialVerifier(hasher as any);
    const res = await v.verify('pw', 'real-hash');
    expect(res).toBe(true);
    expect(hasher.verify).toHaveBeenCalledTimes(1);
    expect(hasher.verify).toHaveBeenCalledWith('pw', 'real-hash');
  });

  it('performs dummy work and returns false for unknown user', async () => {
    const hasher = {
      verify: vi.fn().mockResolvedValue(false),
      hash: vi.fn(),
      needsRehash: vi.fn(),
    };
    const dummy = 'dummy-hash';
    const v = new CredentialVerifier(hasher as any, dummy);
    const res = await v.verify('pw', null);
    expect(res).toBe(false);
    expect(hasher.verify).toHaveBeenCalledTimes(1);
    expect(hasher.verify).toHaveBeenCalledWith('pw', dummy);
  });

  it('returns false for wrong password on known user', async () => {
    const hasher = {
      verify: vi.fn().mockResolvedValue(false),
      hash: vi.fn(),
      needsRehash: vi.fn(),
    };
    const v = new CredentialVerifier(hasher as any);
    const res = await v.verify('pw', 'real-hash');
    expect(res).toBe(false);
  });

  it('maps hasher rejection to false', async () => {
    const hasher = {
      verify: vi.fn().mockRejectedValue(new Error('boom')),
      hash: vi.fn(),
      needsRehash: vi.fn(),
    };
    const v = new CredentialVerifier(hasher as any);
    const res = await v.verify('pw', 'real-hash');
    expect(res).toBe(false);
  });

  it('supports deps object', async () => {
    const hasher = {
      verify: vi.fn().mockResolvedValue(true),
      hash: vi.fn(),
      needsRehash: vi.fn(),
    };
    const v = new CredentialVerifier({ hasher: hasher as any, dummyHash: 'd' });
    await v.verify('pw', null);
    expect(hasher.verify).toHaveBeenCalledWith('pw', 'd');
  });
});
