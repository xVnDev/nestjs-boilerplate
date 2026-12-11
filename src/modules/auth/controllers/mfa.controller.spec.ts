import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { MfaController } from './mfa.controller.js';

const user = { id: 'u1', email: 'a@b.com' } as any;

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
  const controller = new MfaController(
    mfa as any,
    signInService as any,
    sessions as any,
    tokens as any,
  );
  return { controller, mfa, signInService, sessions, tokens };
};

describe('MfaController', () => {
  it('enrolls TOTP', async () => {
    const { controller, mfa } = make();
    mfa.enroll.mockResolvedValue({ secret: 'S', uri: 'otpauth://...' });
    await expect(controller.enroll(user)).resolves.toEqual({
      secret: 'S',
      uri: 'otpauth://...',
    });
    expect(mfa.enroll).toHaveBeenCalledWith('u1', 'a@b.com');
  });

  it('confirms enrollment, rotates/revokes others, returns recovery codes', async () => {
    const { controller, mfa, signInService, sessions, tokens } = make();
    signInService.confirmMfa.mockResolvedValue(true);
    sessions.list.mockResolvedValue([
      {
        id: 's2',
        mfa: 'verified',
        createdAt: new Date('2026-01-02T00:00:00Z'),
      },
    ]);
    mfa.generateRecoveryCodes.mockResolvedValue(['code-1']);

    await expect(
      controller.confirm(user, { code: '123456' } as any),
    ).resolves.toEqual({ recoveryCodes: ['code-1'] });
    expect(signInService.confirmMfa).toHaveBeenCalledWith('u1', '123456');
    expect(sessions.revokeAll).toHaveBeenCalledWith('u1', { except: 's2' });
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1');
  });

  it('rejects invalid confirm code', async () => {
    const { controller, signInService } = make();
    signInService.confirmMfa.mockResolvedValue(false);
    await expect(
      controller.confirm(user, { code: 'bad' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('verifies pending session second factor', async () => {
    const { controller, signInService } = make();
    signInService.completeMfa.mockResolvedValue({ session: { id: 's1' } });
    await expect(
      controller.verify(user, { code: '123456' } as any),
    ).resolves.toEqual({ user });
  });

  it('rejects invalid verify code', async () => {
    const { controller, signInService } = make();
    signInService.completeMfa.mockResolvedValue(null);
    await expect(
      controller.verify(user, { code: 'bad' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('disables MFA and revokes other sessions/tokens', async () => {
    const { controller, mfa, signInService, sessions, tokens } = make();
    signInService.rotateSession.mockResolvedValue({ session: { id: 's2' } });
    await expect(controller.disable(user)).resolves.toEqual({ disabled: true });
    expect(mfa.disable).toHaveBeenCalledWith('u1');
    expect(sessions.revokeAll).toHaveBeenCalledWith('u1', { except: 's2' });
    expect(tokens.revokeAll).toHaveBeenCalledWith('u1');
  });
});
