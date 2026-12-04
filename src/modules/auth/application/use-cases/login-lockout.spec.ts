import { describe, expect, it, vi } from 'vitest';
import { LoginUseCase } from '../../use-cases/login.use-case.js';
import { LockoutPolicy } from '../../../security/domain/lockout-policy.js';

function makeUser(overrides: Record<string, unknown> = {}) {
  const base: any = {
    id: 'user-1',
    email: 'user@example.com',
    passwordHash: 'hash',
    emailVerified: true,
    sub: { toString: () => 'local:user-1' },
    roles: ['user'],
    failedLoginAttempts: 0,
    lockoutLevel: null,
    lockedUntil: null,
    temporaryLockCount: 0,
    applyLockoutState: vi.fn(function (this: any, state: any) {
      if (state.failedLoginAttempts !== undefined)
        this.failedLoginAttempts = state.failedLoginAttempts;
      if (state.lockoutLevel !== undefined)
        this.lockoutLevel = state.lockoutLevel;
      if (state.lockedUntil !== undefined) this.lockedUntil = state.lockedUntil;
      if (state.temporaryLockCount !== undefined)
        this.temporaryLockCount = state.temporaryLockCount;
    }),
    clearLockout: vi.fn(function (this: any) {
      this.failedLoginAttempts = 0;
      this.lockoutLevel = null;
      this.lockedUntil = null;
      this.temporaryLockCount = 0;
    }),
  };
  return Object.assign(base, overrides);
}

describe('login lockout levels', () => {
  it('rejects locked account before password verification and does not disclose level', async () => {
    const user = makeUser({ lockoutLevel: 'permanent' });
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      save: vi.fn(),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = {
      issueAccessToken: vi.fn(),
      issueRefreshToken: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(true),
      recordFailure: vi.fn(),
      reset: vi.fn(),
    } as any;
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 30,
      permanentAfterCycles: 2,
    });
    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
      undefined,
      undefined,
      undefined,
      policy,
    );

    const result: any = await useCase.execute({
      email: user.email,
      password: 'bad-password',
    });

    expect(result.kind ?? result.status).toBe('locked');
    expect(hasher.verify).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toMatch(/temporary|permanent|level/i);
  });

  it('applies temporary lock on threshold failure', async () => {
    const user = makeUser({ failedLoginAttempts: 1, temporaryLockCount: 0 });
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(false),
    } as any;
    const issuer = {
      issueAccessToken: vi.fn(),
      issueRefreshToken: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(false),
      recordFailure: vi.fn().mockResolvedValue(2),
      reset: vi.fn(),
    } as any;
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 30,
      permanentAfterCycles: 3,
    });
    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
      undefined,
      undefined,
      undefined,
      policy,
    );

    const result: any = await useCase.execute({
      email: user.email,
      password: 'wrong',
    });

    expect(result.kind ?? result.status).toBe('invalidCredentials');
    expect(store.recordFailure).toHaveBeenCalled();
    expect(user.lockoutLevel).toBe('temporary');
    expect(user.temporaryLockCount).toBe(1);
    expect(user.lockedUntil).toBeInstanceOf(Date);
    expect(users.save).toHaveBeenCalled();
  });

  it('escalates to permanent after configured cycles', async () => {
    const user = makeUser({
      failedLoginAttempts: 1,
      temporaryLockCount: 1,
      lockoutLevel: null,
    });
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(false),
    } as any;
    const issuer = {
      issueAccessToken: vi.fn(),
      issueRefreshToken: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(false),
      recordFailure: vi.fn().mockResolvedValue(2),
      reset: vi.fn(),
    } as any;
    const policy = new LockoutPolicy({
      maxFailedAttempts: 2,
      windowSeconds: 60,
      temporaryLockSeconds: 30,
      permanentAfterCycles: 2,
    });
    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
      undefined,
      undefined,
      undefined,
      policy,
    );

    await useCase.execute({ email: user.email, password: 'wrong' });

    expect(user.lockoutLevel).toBe('permanent');
    expect(user.lockedUntil).toBeNull();
  });
});
