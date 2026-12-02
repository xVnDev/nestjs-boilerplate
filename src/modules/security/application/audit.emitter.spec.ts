/**
 * @file Unit tests for the audit emitter and the sensitive paths that use it.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  AuditEmitter,
  hashAuditIdentifier,
  isAuditEmitter,
} from './audit.emitter.js';
import { AuditLogMemoryAdapter } from '../adapters/audit-log.memory.adapter.js';
import { EnrollTotpUseCase } from './use-cases/enroll-totp.use-case.js';
import { ToggleTotpUseCase } from './use-cases/toggle-totp.use-case.js';
import { VerifyRecoveryCodeUseCase } from './use-cases/verify-recovery-code.use-case.js';
import { VerifyOtpUseCase } from './use-cases/verify-otp.use-case.js';
import { VerifyMagicLinkUseCase } from './use-cases/verify-magic-link.use-case.js';
import { RevokeDeviceUseCase } from './use-cases/revoke-device.use-case.js';
import { LockoutGuardService } from './use-cases/lockout-guard.service.js';
import { LoginUseCase } from '../../auth/use-cases/login.use-case.js';
import { ResetPasswordUseCase } from '../../auth/use-cases/reset-password.use-case.js';
import { RevokeTokensUseCase } from '../../auth/use-cases/revoke-tokens.use-case.js';

function emitterMock() {
  return { emit: vi.fn().mockResolvedValue(undefined) };
}

function issuerMock() {
  return {
    issueAccessToken: vi.fn().mockResolvedValue('access-token'),
    issueRefreshToken: vi.fn().mockResolvedValue('refresh-token'),
    verify: vi.fn(),
  };
}

function userMock(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'user@example.com',
    passwordHash: 'hash',
    emailVerified: true,
    sub: { toString: () => 'local:user-1' },
    roles: ['user'],
    isActive: true,
    ...overrides,
  };
}

describe('AuditEmitter', () => {
  it('appends a redacted event with hashed network identifiers', async () => {
    const log = new AuditLogMemoryAdapter();
    const emitter = new AuditEmitter(log);

    await emitter.emit({
      actorId: 'user-1',
      action: 'auth.login',
      target: 'user-1',
      outcome: 'success',
      ip: '203.0.113.7',
      userAgent: 'test-agent',
      metadata: {
        email: 'user@example.com',
        password: 'hunter2',
        attempts: 1,
      },
    });

    const [stored] = await log.query();
    expect(stored).toMatchObject({
      actorId: 'user-1',
      action: 'auth.login',
      outcome: 'success',
      correlationId: expect.any(String),
    });
    expect(stored.ipHash).toBe(hashAuditIdentifier('203.0.113.7'));
    expect(stored.userAgentHash).toBe(hashAuditIdentifier('test-agent'));
    expect(stored.metadata).toEqual({
      email: '[REDACTED]',
      password: '[REDACTED]',
      attempts: 1,
    });
  });

  it('hashes empty network fields and preserves explicit values', async () => {
    const log = new AuditLogMemoryAdapter();
    const emitter = new AuditEmitter(undefined, null, log);
    const occurredAt = new Date('2026-01-02T03:04:05.000Z');

    await emitter.emit({
      actorId: 'user-1',
      action: 'auth.login',
      target: 'user-1',
      outcome: 'failure',
      correlationId: 'corr-1',
      occurredAt,
    });

    const [stored] = await log.query();
    expect(stored.ipHash).toBe(hashAuditIdentifier(''));
    expect(stored.userAgentHash).toBe(hashAuditIdentifier(''));
    expect(stored.correlationId).toBe('corr-1');
    expect(stored.occurredAt).toBe(occurredAt);
    expect(stored.metadata).toEqual({});
  });

  it('does nothing when constructed without a log', async () => {
    const emitter = new AuditEmitter();
    await expect(
      emitter.emit({
        actorId: 'user-1',
        action: 'auth.login',
        target: 'user-1',
        outcome: 'success',
      }),
    ).resolves.toBeUndefined();
  });

  it('contains append failures so callers never crash', async () => {
    const emitter = new AuditEmitter({
      append: vi.fn().mockRejectedValue(new Error('store down')),
      query: vi.fn().mockResolvedValue([]),
    });
    await expect(
      emitter.emit({
        actorId: 'user-1',
        action: 'auth.login',
        target: 'user-1',
        outcome: 'success',
      }),
    ).resolves.toBeUndefined();
  });

  it('exposes stable helpers', () => {
    expect(hashAuditIdentifier('same')).toBe(hashAuditIdentifier('same'));
    expect(hashAuditIdentifier('same')).not.toBe(
      hashAuditIdentifier('different'),
    );
    expect(isAuditEmitter(emitterMock())).toBe(true);
    expect(isAuditEmitter({ emit: 'not-a-function' })).toBe(false);
    expect(isAuditEmitter(null)).toBe(false);
  });
});

describe('audit instrumentation', () => {
  it('emits login success, unknown-user failure, wrong-password failure, lockout and MFA challenge', async () => {
    const successAudit = emitterMock();
    const success = new LoginUseCase(
      { findByEmail: vi.fn().mockResolvedValue(userMock()) },
      { hash: vi.fn(), verify: vi.fn().mockResolvedValue(true) },
      issuerMock(),
      { enqueue: vi.fn() },
      undefined,
      undefined,
      undefined,
      undefined,
      successAudit,
    );
    await success.execute({ email: 'user@example.com', password: 'secret' });
    expect(successAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login', outcome: 'success' }),
    );

    const unknownAudit = emitterMock();
    const unknown = new LoginUseCase(
      { findByEmail: vi.fn().mockResolvedValue(null) },
      { hash: vi.fn(), verify: vi.fn().mockResolvedValue(false) },
      issuerMock(),
      { enqueue: vi.fn() },
      undefined,
      undefined,
      undefined,
      undefined,
      unknownAudit,
    );
    await unknown.execute({ email: 'nobody@example.com', password: 'secret' });
    expect(unknownAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login', outcome: 'failure' }),
    );

    const wrongAudit = emitterMock();
    const wrong = new LoginUseCase(
      { findByEmail: vi.fn().mockResolvedValue(userMock()) },
      { hash: vi.fn(), verify: vi.fn().mockResolvedValue(false) },
      issuerMock(),
      { enqueue: vi.fn() },
      undefined,
      undefined,
      undefined,
      undefined,
      wrongAudit,
    );
    await wrong.execute({ email: 'user@example.com', password: 'secret' });
    expect(wrongAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login', outcome: 'failure' }),
    );

    const lockedAudit = emitterMock();
    const locked = new LoginUseCase(
      { findByEmail: vi.fn().mockResolvedValue(userMock()) },
      { hash: vi.fn(), verify: vi.fn() },
      issuerMock(),
      { enqueue: vi.fn() },
      undefined,
      {
        isLocked: vi.fn().mockResolvedValue(true),
        recordFailure: vi.fn(),
        reset: vi.fn(),
      },
      undefined,
      undefined,
      lockedAudit,
    );
    await locked.execute({ email: 'user@example.com', password: 'secret' });
    expect(lockedAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login', outcome: 'denied' }),
    );

    const mfaAudit = emitterMock();
    const mfa = new LoginUseCase(
      { findByEmail: vi.fn().mockResolvedValue(userMock()) },
      { hash: vi.fn(), verify: vi.fn().mockResolvedValue(true) },
      issuerMock(),
      { enqueue: vi.fn() },
      undefined,
      undefined,
      {
        findByUser: vi.fn().mockResolvedValue({ enabled: true, secret: 'S' }),
        save: vi.fn(),
        delete: vi.fn(),
      },
      { issue: () => 'challenge', consume: vi.fn() },
      mfaAudit,
    );
    await mfa.execute({ email: 'user@example.com', password: 'secret' });
    expect(mfaAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login', outcome: 'success' }),
    );
  });

  it('emits password reset success, invalid-token and unknown-user events', async () => {
    const successAudit = emitterMock();
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue({
        id: 'user-1',
        setPasswordHash: vi.fn(),
      }),
      save: vi.fn().mockResolvedValue(undefined),
    };
    const success = new ResetPasswordUseCase(
      users,
      { hash: vi.fn().mockResolvedValue('new-hash') },
      { issue: vi.fn(), consume: vi.fn().mockResolvedValue('user-1') },
      undefined,
      { add: vi.fn() },
      undefined,
      successAudit,
    );
    await success.execute({ token: 'reset-token', newPassword: 'new-secret' });
    expect(successAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.password.reset',
        outcome: 'success',
      }),
    );

    const invalidAudit = emitterMock();
    const invalid = new ResetPasswordUseCase(
      users,
      { hash: vi.fn() },
      { issue: vi.fn(), consume: vi.fn().mockResolvedValue(null) },
      undefined,
      { add: vi.fn() },
      undefined,
      invalidAudit,
    );
    await invalid.execute({ token: 'bad-token', newPassword: 'new-secret' });
    expect(invalidAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.password.reset',
        outcome: 'failure',
      }),
    );

    const unknownAudit = emitterMock();
    const unknown = new ResetPasswordUseCase(
      {
        findByEmail: vi.fn(),
        findById: vi.fn().mockResolvedValue(null),
        save: vi.fn(),
      },
      { hash: vi.fn() },
      { issue: vi.fn(), consume: vi.fn().mockResolvedValue('user-1') },
      undefined,
      { add: vi.fn() },
      undefined,
      unknownAudit,
    );
    await unknown.execute({ token: 'reset-token', newPassword: 'new-secret' });
    expect(unknownAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.password.reset',
        outcome: 'failure',
      }),
    );
  });

  it('emits TOTP enrollment and toggle events', async () => {
    const enrollAudit = emitterMock();
    const enroll = new EnrollTotpUseCase(
      { generateSecret: () => 'SECRET', buildUri: () => 'otpauth://totp' },
      { save: vi.fn(), findByUser: vi.fn() },
      undefined,
      enrollAudit,
    );
    await enroll.execute({ userId: 'user-1' });
    expect(enrollAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.totp.enroll',
        outcome: 'success',
      }),
    );

    const notEnrolledAudit = emitterMock();
    const notEnrolled = new ToggleTotpUseCase(
      { verify: vi.fn() },
      { findByUser: vi.fn().mockResolvedValue(null) },
      notEnrolledAudit,
    );
    await notEnrolled.execute({ userId: 'user-1', token: '123456' });
    expect(notEnrolledAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.totp.toggle',
        outcome: 'denied',
      }),
    );

    const invalidAudit = emitterMock();
    const invalid = new ToggleTotpUseCase(
      { verify: vi.fn().mockResolvedValue(false) },
      {
        findByUser: vi.fn().mockResolvedValue({
          enabled: false,
          secret: 'S',
          enable: vi.fn(),
          disable: vi.fn(),
        }),
      },
      invalidAudit,
    );
    await invalid.execute({ userId: 'user-1', token: '000000' });
    expect(invalidAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.totp.toggle',
        outcome: 'failure',
      }),
    );

    const successAudit = emitterMock();
    const enrollment = {
      enabled: false,
      secret: 'S',
      enable: vi.fn(),
      disable: vi.fn(),
    };
    const success = new ToggleTotpUseCase(
      { verify: vi.fn().mockResolvedValue(true) },
      { findByUser: vi.fn().mockResolvedValue(enrollment), save: vi.fn() },
      successAudit,
    );
    await success.execute({ userId: 'user-1', token: '123456' });
    expect(successAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.totp.toggle',
        outcome: 'success',
      }),
    );
  });

  it('emits recovery-code verification events without the code', async () => {
    const missingAudit = emitterMock();
    const missing = new VerifyRecoveryCodeUseCase(
      { consume: vi.fn() },
      missingAudit,
    );
    await missing.execute({});
    expect(missingAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.recovery-code.verify',
        outcome: 'failure',
      }),
    );
    expect(missingAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: hashAuditIdentifier('') }),
    );

    const invalidAudit = emitterMock();
    const invalid = new VerifyRecoveryCodeUseCase(
      { consume: vi.fn().mockResolvedValue(false) },
      invalidAudit,
    );
    await invalid.execute({ userId: 'user-1', code: 'bad-code' });
    expect(invalidAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.recovery-code.verify',
        outcome: 'failure',
      }),
    );
    expect(JSON.stringify(invalidAudit.emit.mock.calls)).not.toContain(
      'bad-code',
    );

    const successAudit = emitterMock();
    const success = new VerifyRecoveryCodeUseCase(
      { consume: vi.fn().mockResolvedValue(true) },
      successAudit,
    );
    await success.execute({ userId: 'user-1', code: 'good-code' });
    expect(successAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.recovery-code.verify',
        outcome: 'success',
      }),
    );
  });

  it('emits OTP and magic-link verification events without secrets', async () => {
    const otpAudit = emitterMock();
    const otp = new VerifyOtpUseCase(
      { verify: vi.fn().mockResolvedValue(false) },
      otpAudit,
    );
    await otp.execute({ code: '123456', email: 'user@example.com' });
    expect(otpAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.otp.verify',
        outcome: 'failure',
      }),
    );

    const otpValidAudit = emitterMock();
    const otpValid = new VerifyOtpUseCase(
      { verify: vi.fn().mockResolvedValue(true) },
      otpValidAudit,
    );
    await otpValid.execute({ code: '123456', email: 'user@example.com' });
    expect(otpValidAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.otp.verify',
        outcome: 'success',
      }),
    );

    const invalidAudit = emitterMock();
    const invalid = new VerifyMagicLinkUseCase(
      { consume: vi.fn().mockResolvedValue(null) },
      invalidAudit,
    );
    await invalid.execute({ token: 'bad-token' });
    expect(invalidAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.magic-link.verify',
        outcome: 'failure',
      }),
    );

    const successAudit = emitterMock();
    const success = new VerifyMagicLinkUseCase(
      {
        consume: vi
          .fn()
          .mockResolvedValue({ subject: 'user@example.com', purpose: 'login' }),
      },
      successAudit,
    );
    await success.execute({ token: 'good-token' });
    expect(successAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.magic-link.verify',
        outcome: 'success',
      }),
    );
  });

  it('emits device revocation success and denial', async () => {
    const successAudit = emitterMock();
    const success = new RevokeDeviceUseCase(
      { revoke: vi.fn().mockResolvedValue(true) } as any,
      undefined,
      successAudit as any,
    );
    await success.execute('user-1', 'device-1');
    expect(successAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.device.revoke',
        outcome: 'success',
      }),
    );

    const deniedAudit = emitterMock();
    const denied = new RevokeDeviceUseCase(
      { revoke: vi.fn().mockResolvedValue(false) } as any,
      undefined,
      deniedAudit as any,
    );
    await expect(denied.execute('user-1', 'device-1')).rejects.toThrow(
      'device not found',
    );
    expect(deniedAudit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.device.revoke',
        outcome: 'denied',
      }),
    );
  });

  it('emits lockout failures, resets and denials', async () => {
    const audit = emitterMock();
    const store = {
      isLocked: vi.fn().mockResolvedValue(true),
      recordFailure: vi.fn().mockResolvedValue(3),
      reset: vi.fn().mockResolvedValue(undefined),
    };
    const service = new LockoutGuardService(store, audit);

    await service.recordFailure('user@example.com');
    await service.reset('user@example.com');
    await expect(service.assertNotLocked('user@example.com')).rejects.toThrow(
      'account temporarily locked',
    );
    expect(audit.emit).toHaveBeenCalledTimes(3);
    expect(audit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.lockout',
        outcome: 'failure',
      }),
    );
    expect(audit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'security.lockout.reset',
        outcome: 'success',
      }),
    );
  });

  it('emits token revocation events', async () => {
    const audit = emitterMock();
    const family = {
      id: 'family-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 60_000),
      revokeFamily: vi.fn(),
    };
    const useCase = new RevokeTokensUseCase(
      { revokeByUser: vi.fn().mockResolvedValue([family]) } as any,
      { add: vi.fn() } as any,
      undefined,
      audit as any,
    );
    await useCase.execute({ scope: 'user', userId: 'user-1' });
    expect(audit.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.tokens.revoke',
        outcome: 'success',
      }),
    );
  });
});
