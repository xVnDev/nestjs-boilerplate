import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import {
  SECURITY_EVENT,
  SecurityEventType,
} from '../events/security-events.js';
import { MfaController } from './mfa.controller.js';

const user = { id: 'u1', email: 'a@b.com' } as any;
const request = {
  ip: '203.0.113.7',
  headers: { 'user-agent': 'vitest' },
} as unknown as Request;

const make = () => {
  const mfa = {
    enroll: vi.fn(),
    generateRecoveryCodes: vi.fn(),
    disable: vi.fn(),
  };
  const signInService = {
    confirmMfa: vi.fn(),
    rotateSession: vi.fn(),
    completeMfa: vi.fn(),
  };
  const sessions = { revokeAll: vi.fn(), list: vi.fn() };
  const tokens = { revokeAll: vi.fn() };
  const events = { emit: vi.fn() };
  const users = { findById: vi.fn() };
  const controller = new MfaController(
    mfa as any,
    signInService as any,
    sessions as any,
    tokens as any,
    events as unknown as EventEmitter2,
    users as any,
  );
  return { controller, mfa, signInService, sessions, tokens, events, users };
};

describe('MfaController', () => {
  it('enrolls TOTP', async () => {
    const { controller, mfa, events } = make();
    mfa.enroll.mockResolvedValue({ secret: 'S', uri: 'otpauth://...' });
    await expect(controller.enroll(user, request)).resolves.toEqual({
      secret: 'S',
      uri: 'otpauth://...',
    });
    expect(mfa.enroll).toHaveBeenCalledWith('u1', 'a@b.com');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaEnrollmentStarted,
        userId: 'u1',
        ip: '203.0.113.7',
        userAgent: 'vitest',
        metadata: { replace: false },
      }),
    );
  });

  it('starts replacement enrollment for a verified session', async () => {
    const { controller, mfa, events } = make();
    mfa.enroll.mockResolvedValue({ secret: 'N', uri: 'otpauth://new' });

    await expect(controller.replace(user, request)).resolves.toEqual({
      secret: 'N',
      uri: 'otpauth://new',
    });
    expect(mfa.enroll).toHaveBeenCalledWith('u1', 'a@b.com', {
      replace: true,
    });
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaEnrollmentStarted,
        metadata: { replace: true },
      }),
    );
  });

  it('confirms enrollment, rotates/revokes others, returns recovery codes', async () => {
    const { controller, mfa, signInService, sessions, tokens, events } = make();
    signInService.confirmMfa.mockResolvedValue(true);
    sessions.list.mockResolvedValue([
      {
        id: 'old',
        mfa: 'verified',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
      {
        id: 's2',
        mfa: 'verified',
        createdAt: new Date('2026-01-02T00:00:00Z'),
      },
      {
        id: 'pending',
        mfa: 'pending',
        createdAt: new Date('2026-01-03T00:00:00Z'),
      },
    ]);
    mfa.generateRecoveryCodes.mockResolvedValue(['code-1']);

    await expect(
      controller.confirm(user, { code: '123456' } as any, request),
    ).resolves.toEqual({ recoveryCodes: ['code-1'] });
    expect(signInService.confirmMfa).toHaveBeenCalledWith('u1', '123456');
    expect(sessions.revokeAll).toHaveBeenCalledWith('u1', { except: 's2' });
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaEnrolled,
        userId: 'u1',
        ip: '203.0.113.7',
      }),
    );
  });

  it('revokes all sessions when no verified current session exists', async () => {
    const { controller, mfa, signInService, sessions, tokens } = make();
    signInService.confirmMfa.mockResolvedValue(true);
    sessions.list.mockResolvedValue([
      { id: 'p', mfa: 'pending', createdAt: new Date() },
    ]);
    mfa.generateRecoveryCodes.mockResolvedValue(['code-1']);

    await controller.confirm(user, { code: '123456' } as any, request);

    expect(sessions.revokeAll).toHaveBeenCalledWith('u1', undefined);
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1');
  });

  it('rejects invalid confirm code', async () => {
    const { controller, signInService, events } = make();
    signInService.confirmMfa.mockResolvedValue(false);
    await expect(
      controller.confirm(user, { code: 'bad' } as any, request),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaEnrollmentFailed,
        userId: 'u1',
        metadata: { reason: 'invalid_code' },
      }),
    );
  });

  it('verifies pending session second factor', async () => {
    const { controller, signInService, events } = make();
    signInService.completeMfa.mockResolvedValue({ session: { id: 's1' } });
    await expect(
      controller.verify(user, { code: '123456' } as any, request),
    ).resolves.toEqual({ user });
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaVerified,
        userId: 'u1',
        metadata: { method: 'totp' },
      }),
    );
  });

  it('loads the user when a pending session verifies on a public route', async () => {
    const { controller, signInService, users, events } = make();
    users.findById.mockResolvedValue(user);
    signInService.completeMfa.mockResolvedValue({
      session: { id: 's1', userId: 'u1' },
    });

    await expect(
      controller.verify(null, { code: '123456' } as any, request),
    ).resolves.toEqual({ user });
    expect(users.findById).toHaveBeenCalledWith('u1');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaVerified,
        userId: 'u1',
      }),
    );
  });

  it('rejects a completed session whose user no longer exists', async () => {
    const { controller, signInService, users, events } = make();
    users.findById.mockResolvedValue(null);
    signInService.completeMfa.mockResolvedValue({
      session: { id: 's1', userId: 'missing' },
    });

    await expect(
      controller.verify(null, { code: '123456' } as any, request),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(users.findById).toHaveBeenCalledWith('missing');
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('verifies a signed-in pending session with a recovery code', async () => {
    const { controller, signInService, events } = make();
    signInService.completeMfa.mockResolvedValue({ session: { id: 's1' } });

    await controller.verify(user, { recoveryCode: 'recovery' } as any, request);

    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaVerified,
        metadata: { method: 'recovery_code' },
      }),
    );
  });

  it('rejects invalid verify code', async () => {
    const { controller, signInService, events } = make();
    signInService.completeMfa.mockResolvedValue(null);
    await expect(
      controller.verify(user, { code: 'bad' } as any, request),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaVerificationFailed,
        userId: 'u1',
        metadata: { reason: 'invalid_code' },
      }),
    );
  });

  it('disables MFA and revokes other sessions/tokens', async () => {
    const { controller, mfa, signInService, sessions, tokens, events } = make();
    signInService.rotateSession.mockResolvedValue({ session: { id: 's2' } });
    await expect(controller.disable(user, request)).resolves.toEqual({
      disabled: true,
    });
    expect(mfa.disable).toHaveBeenCalledWith('u1');
    expect(sessions.revokeAll).toHaveBeenCalledWith('u1', { except: 's2' });
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.mfaDisabled,
        userId: 'u1',
      }),
    );
  });

  it('disables MFA when no rotated session is returned', async () => {
    const { controller, mfa, signInService, sessions, tokens } = make();
    signInService.rotateSession.mockResolvedValue(null);

    await expect(controller.disable(user, request)).resolves.toEqual({
      disabled: true,
    });

    expect(mfa.disable).toHaveBeenCalledWith('u1');
    expect(sessions.revokeAll).toHaveBeenCalledWith('u1', undefined);
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1');
  });
});
