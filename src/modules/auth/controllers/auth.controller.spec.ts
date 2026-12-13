import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  EmailVerificationService,
  PasswordResetResult,
  SessionRecord,
  SessionService,
  SignInService,
  TokenPair,
  TokenService,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { AuthController } from './auth.controller.js';
import type { AccountMailService } from '../services/account-mail.service.js';
import type { CredentialsService } from '../services/credentials.service.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: false,
  roles: ['customer'],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const pair: TokenPair = {
  accessToken: 'access',
  expiresIn: 900,
  refreshToken: 'refresh',
};

const resetResult: PasswordResetResult = { userId: 'user' };

const sessionRecord: SessionRecord = {
  id: 'session',
  userId: 'user',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  expiresAt: new Date('2026-01-08T00:00:00.000Z'),
  lastActiveAt: new Date('2026-01-02T00:00:00.000Z'),
  mfa: 'verified',
  metadata: { userAgent: 'vitest' },
};

const createController = () => {
  const credentials = {
    register: vi.fn(),
    verify: vi.fn(),
    changePassword: vi.fn(),
  };
  const signInService = {
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutEverywhere: vi.fn(),
  };
  const tokens = { issue: vi.fn(), refresh: vi.fn(), revoke: vi.fn() };
  const sessions = { list: vi.fn(), revoke: vi.fn(), revokeAll: vi.fn() };
  const verification = { verify: vi.fn() };
  const accountMail = {
    sendVerification: vi.fn(),
    requestPasswordReset: vi.fn(),
    resetPassword: vi.fn(),
  };
  const controller = new AuthController(
    credentials as unknown as CredentialsService,
    signInService as unknown as SignInService,
    tokens as unknown as TokenService,
    sessions as unknown as SessionService,
    verification as unknown as EmailVerificationService,
    accountMail as unknown as AccountMailService,
  );

  return {
    controller,
    credentials,
    signInService,
    tokens,
    sessions,
    verification,
    accountMail,
  };
};

describe('AuthController', () => {
  it('creates an account and signs the browser in', async () => {
    const { controller, credentials, signInService, accountMail } =
      createController();
    credentials.register.mockResolvedValue(user);
    signInService.signIn.mockResolvedValue({ session: { mfa: undefined } });

    await expect(
      controller.signUp({
        email: 'ada@example.com',
        password: 'correct horse',
      }),
    ).resolves.toEqual({ user, mfaRequired: undefined });
    expect(credentials.register).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct horse',
    });
    expect(signInService.signIn).toHaveBeenCalledWith('user', {
      method: 'password',
    });
    expect(accountMail.sendVerification).toHaveBeenCalledWith(user);
  });

  it('signs the browser in with a correct password', async () => {
    const { controller, credentials, signInService } = createController();
    credentials.verify.mockResolvedValue(user);
    signInService.signIn.mockResolvedValue({ session: { mfa: undefined } });

    await expect(
      controller.signIn({
        email: 'ada@example.com',
        password: 'correct horse',
      }),
    ).resolves.toEqual({ user, mfaRequired: undefined });
    expect(signInService.signIn).toHaveBeenCalledWith('user', {
      method: 'password',
    });
  });

  it('rejects a wrong address or password without starting a session', async () => {
    const { controller, credentials, signInService } = createController();
    credentials.verify.mockResolvedValue(undefined);

    await expect(
      controller.signIn({
        email: 'ada@example.com',
        password: 'wrong password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signInService.signIn).not.toHaveBeenCalled();
  });

  it('ends the browser session', async () => {
    const { controller, signInService } = createController();

    await expect(controller.signOut()).resolves.toBeUndefined();
    expect(signInService.signOut).toHaveBeenCalledOnce();
  });

  it('ends every session of the signed-in user', async () => {
    const { controller, signInService } = createController();

    await expect(controller.signOutEverywhere(user)).resolves.toBeUndefined();
    expect(signInService.signOutEverywhere).toHaveBeenCalledWith('user');
  });

  it('lists the sessions, marking the current one', async () => {
    const { controller, sessions } = createController();
    sessions.list.mockResolvedValue([
      sessionRecord,
      { ...sessionRecord, id: 'other' },
    ]);

    await expect(controller.listSessions(user, sessionRecord)).resolves.toEqual(
      {
        sessions: [
          {
            id: 'session',
            createdAt: sessionRecord.createdAt,
            expiresAt: sessionRecord.expiresAt,
            lastActiveAt: sessionRecord.lastActiveAt,
            mfa: 'verified',
            metadata: { userAgent: 'vitest' },
            current: true,
          },
          {
            id: 'other',
            createdAt: sessionRecord.createdAt,
            expiresAt: sessionRecord.expiresAt,
            lastActiveAt: sessionRecord.lastActiveAt,
            mfa: 'verified',
            metadata: { userAgent: 'vitest' },
            current: false,
          },
        ],
      },
    );
    expect(sessions.list).toHaveBeenCalledWith('user');
  });

  it('marks no session when the request used a bearer token', async () => {
    const { controller, sessions } = createController();
    sessions.list.mockResolvedValue([sessionRecord]);

    const { sessions: listed } = await controller.listSessions(user, {
      sub: 'user',
    });

    expect(listed[0]?.current).toBe(false);
  });

  it('marks no session when the request had none', async () => {
    const { controller, sessions } = createController();
    sessions.list.mockResolvedValue([sessionRecord]);

    const { sessions: listed } = await controller.listSessions(user, null);

    expect(listed[0]?.current).toBe(false);
  });

  it('ends one of the user sessions', async () => {
    const { controller, sessions } = createController();
    sessions.revoke.mockResolvedValue(true);

    await expect(
      controller.revokeSession('session', user),
    ).resolves.toBeUndefined();
    expect(sessions.revoke).toHaveBeenCalledWith('session', { userId: 'user' });
  });

  it('answers 404 for a session that is not the user one', async () => {
    const { controller, sessions } = createController();
    sessions.revoke.mockResolvedValue(false);

    await expect(
      controller.revokeSession('missing', user),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns mfaRequired when session sign-in is pending MFA', async () => {
    const { controller, credentials, signInService } = createController();
    credentials.verify.mockResolvedValue(user);
    signInService.signIn.mockResolvedValue({ session: { mfa: 'pending' } });

    await expect(
      controller.signIn({
        email: 'ada@example.com',
        password: 'correct horse',
      }),
    ).resolves.toEqual({ user, mfaRequired: true });
  });

  it('issues a token pair to a token client', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockResolvedValue(pair);

    await expect(
      controller.issueTokens({
        email: 'ada@example.com',
        password: 'correct horse',
      } as never),
    ).resolves.toBe(pair);
    expect(tokens.issue).toHaveBeenCalledWith('user', {
      method: 'password',
      claims: { amr: ['pwd'] },
      secondFactor: undefined,
    });
  });

  it('passes a second factor when the token client includes one', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockResolvedValue(pair);

    await controller.issueTokens({
      email: 'ada@example.com',
      password: 'correct horse',
      code: '123456',
    } as never);

    expect(tokens.issue).toHaveBeenCalledWith('user', {
      method: 'password',
      claims: { amr: ['pwd'] },
      secondFactor: { code: '123456', recoveryCode: undefined },
    });
  });

  it('returns mfaRequired for token clients when MFA is needed', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockRejectedValue({ code: 'mfa_required' });

    await expect(
      controller.issueTokens({
        email: 'ada@example.com',
        password: 'correct horse',
      } as never),
    ).resolves.toEqual({
      mfaRequired: true,
      methods: ['totp', 'recovery-code'],
    });
  });

  it('rethrows unexpected token issuance errors', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockRejectedValue(new Error('boom'));

    await expect(
      controller.issueTokens({
        email: 'ada@example.com',
        password: 'correct horse',
      } as never),
    ).rejects.toThrow('boom');
  });

  it('rejects a token request with a wrong password', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(undefined);

    await expect(
      controller.issueTokens({
        email: 'ada@example.com',
        password: 'wrong password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('rotates a refresh token', async () => {
    const { controller, tokens } = createController();
    tokens.refresh.mockResolvedValue(pair);

    await expect(
      controller.refreshTokens({ refreshToken: 'refresh' }),
    ).resolves.toBe(pair);
    expect(tokens.refresh).toHaveBeenCalledWith('refresh');
  });

  it('revokes a refresh token', async () => {
    const { controller, tokens } = createController();

    await expect(
      controller.revokeTokens({ refreshToken: 'refresh' }),
    ).resolves.toBeUndefined();
    expect(tokens.revoke).toHaveBeenCalledWith('refresh');
  });

  it('burns a verification link', async () => {
    const { controller, verification } = createController();
    verification.verify.mockResolvedValue({
      userId: 'user',
      email: 'ada@example.com',
    });

    await expect(
      controller.verifyEmail({ token: 'verify' }),
    ).resolves.toBeUndefined();
    expect(verification.verify).toHaveBeenCalledWith('verify');
  });

  it('rejects an unknown or expired verification link', async () => {
    const { controller, verification } = createController();
    verification.verify.mockResolvedValue(null);

    await expect(
      controller.verifyEmail({ token: 'used' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('mails a new verification link', async () => {
    const { controller, accountMail } = createController();
    accountMail.sendVerification.mockResolvedValue({ sent: true });

    await expect(controller.resendEmailVerification(user)).resolves.toEqual({
      sent: true,
    });
    expect(accountMail.sendVerification).toHaveBeenCalledWith(user);
  });

  it('starts a password reset for any address', () => {
    const { controller, accountMail } = createController();

    expect(() =>
      controller.forgotPassword({ email: 'ada@example.com' }),
    ).not.toThrow();
    expect(accountMail.requestPasswordReset).toHaveBeenCalledWith(
      'ada@example.com',
    );
  });

  it('sets a new password from a reset link', async () => {
    const { controller, accountMail } = createController();
    accountMail.resetPassword.mockResolvedValue(resetResult);

    await expect(
      controller.resetPassword({ token: 'reset', password: 'new password' }),
    ).resolves.toBeUndefined();
    expect(accountMail.resetPassword).toHaveBeenCalledWith(
      'reset',
      'new password',
    );
  });

  it('rejects an unknown or expired reset link', async () => {
    const { controller, accountMail } = createController();
    accountMail.resetPassword.mockResolvedValue(null);

    await expect(
      controller.resetPassword({ token: 'used', password: 'new password' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('changes the password and keeps the current session', async () => {
    const { controller, credentials, sessions } = createController();

    await expect(
      controller.changePassword(
        {
          currentPassword: 'correct horse',
          newPassword: 'correct horse battery staple',
        },
        user,
        sessionRecord,
      ),
    ).resolves.toBeUndefined();

    expect(credentials.changePassword).toHaveBeenCalledWith(
      'user',
      'correct horse',
      'correct horse battery staple',
    );
    expect(sessions.revokeAll).toHaveBeenCalledWith('user', {
      except: 'session',
    });
  });

  it('changes the password for a bearer client without a session', async () => {
    const { controller, credentials, sessions } = createController();

    await controller.changePassword(
      {
        currentPassword: 'correct horse',
        newPassword: 'correct horse battery staple',
      },
      user,
      { sub: 'user', roles: ['customer'] },
    );

    expect(credentials.changePassword).toHaveBeenCalled();
    expect(sessions.revokeAll).toHaveBeenCalledWith('user', undefined);
  });

  it('leaves the sessions alone when the current password is wrong', async () => {
    const { controller, credentials, sessions } = createController();
    credentials.changePassword.mockRejectedValue(
      new UnauthorizedException('Invalid current password'),
    );

    await expect(
      controller.changePassword(
        { currentPassword: 'wrong', newPassword: 'new password' },
        user,
        sessionRecord,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(sessions.revokeAll).not.toHaveBeenCalled();
  });
});
