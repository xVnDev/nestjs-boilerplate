import {
  BadRequestException,
  HttpException,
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
import type { Request, Response } from 'express';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { I18nContext } from '@nestjs/i18n';
import type { User } from '../../users/users.types.js';
import { AuthController } from './auth.controller.js';
import type { AccountMailService } from '../services/account-mail.service.js';
import type { CredentialsService } from '../services/credentials.service.js';
import type { LoginAttemptsService } from '../services/login-attempts.service.js';
import type { SecurityEventsService } from '../services/security-events.service.js';
import type { SecurityNotificationsService } from '../services/security-notifications.service.js';
import {
  SECURITY_EVENT,
  SecurityEventType,
} from '../events/security-events.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: false,
  roles: ['customer'],
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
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
  const loginAttempts = {
    status: vi.fn(),
    stuffingStatus: vi.fn(),
    recordFailure: vi.fn(),
    clear: vi.fn(),
  };
  loginAttempts.status.mockResolvedValue({
    failures: 0,
    blocked: false,
    retryAfterMs: 0,
  });
  loginAttempts.stuffingStatus.mockResolvedValue({
    accounts: 0,
    blocked: false,
    retryAfterMs: 0,
  });
  loginAttempts.recordFailure.mockResolvedValue({
    failures: 1,
    blocked: false,
    retryAfterMs: 500,
  });
  loginAttempts.clear.mockResolvedValue(undefined);
  const notifications = { notifyNewSignIn: vi.fn() };
  notifications.notifyNewSignIn.mockResolvedValue({ sent: true });
  const securityEvents = { record: vi.fn(), listForUser: vi.fn() };
  const events = { emit: vi.fn() };
  const i18n = { locale: 'en' };
  const request = { ip: '203.0.113.7' } as unknown as Request;
  const setHeader = vi.fn();
  const response = { setHeader } as unknown as Response;
  const controller = new AuthController(
    credentials as unknown as CredentialsService,
    signInService as unknown as SignInService,
    tokens as unknown as TokenService,
    sessions as unknown as SessionService,
    verification as unknown as EmailVerificationService,
    accountMail as unknown as AccountMailService,
    loginAttempts as unknown as LoginAttemptsService,
    notifications as unknown as SecurityNotificationsService,
    securityEvents as unknown as SecurityEventsService,
    events as unknown as EventEmitter2,
    i18n as unknown as I18nContext,
  );

  return {
    controller,
    credentials,
    signInService,
    tokens,
    sessions,
    verification,
    accountMail,
    loginAttempts,
    notifications,
    securityEvents,
    events,
    i18n,
    request,
    response,
    setHeader,
  };
};

describe('AuthController', () => {
  it('creates an account and signs the browser in', async () => {
    const {
      controller,
      credentials,
      signInService,
      accountMail,
      i18n,
      request,
      response,
    } = createController();
    credentials.register.mockResolvedValue(user);
    signInService.signIn.mockResolvedValue({ session: { mfa: undefined } });
    i18n.locale = 'vi';

    await expect(
      controller.signUp(
        {
          email: 'ada@example.com',
          password: 'correct horse',
        },
        request,
        response,
      ),
    ).resolves.toEqual({ user, mfaRequired: undefined });
    expect(credentials.register).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct horse',
      locale: 'vi',
    });
    expect(signInService.signIn).toHaveBeenCalledWith('user', {
      method: 'password',
    });
    expect(accountMail.sendVerification).toHaveBeenCalledWith(user);
  });

  it('signs the browser in with a correct password', async () => {
    const {
      controller,
      credentials,
      signInService,
      loginAttempts,
      notifications,
      events,
      request,
      response,
    } = createController();
    credentials.verify.mockResolvedValue(user);
    signInService.signIn.mockResolvedValue({ session: { mfa: undefined } });

    await expect(
      controller.signIn(
        {
          email: 'ada@example.com',
          password: 'correct horse',
        },
        request,
        response,
      ),
    ).resolves.toEqual({ user, mfaRequired: undefined });
    expect(signInService.signIn).toHaveBeenCalledWith('user', {
      method: 'password',
    });
    expect(loginAttempts.clear).toHaveBeenCalledWith(
      'ada@example.com',
      '203.0.113.7',
    );
    expect(notifications.notifyNewSignIn).toHaveBeenCalledWith(user, {
      ip: '203.0.113.7',
      userAgent: null,
    });
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signInSucceeded,
        userId: 'user',
        ip: '203.0.113.7',
        metadata: { context: 'sign-in' },
      }),
    );
  });

  it('rejects a wrong address or password without starting a session', async () => {
    const {
      controller,
      credentials,
      signInService,
      loginAttempts,
      notifications,
      events,
      request,
      response,
      setHeader,
    } = createController();
    credentials.verify.mockResolvedValue(undefined);

    await expect(
      controller.signIn(
        {
          email: 'ada@example.com',
          password: 'wrong password',
        },
        request,
        response,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signInService.signIn).not.toHaveBeenCalled();
    expect(notifications.notifyNewSignIn).not.toHaveBeenCalled();
    expect(loginAttempts.recordFailure).toHaveBeenCalledWith(
      'ada@example.com',
      '203.0.113.7',
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '1');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signInFailed,
        metadata: {
          email: 'ada@example.com',
          reason: 'invalid_credentials',
          context: 'sign-in',
        },
      }),
    );
  });

  it('answers 429 once the failures reach the limit', async () => {
    const {
      controller,
      credentials,
      loginAttempts,
      events,
      request,
      response,
      setHeader,
    } = createController();
    credentials.verify.mockResolvedValue(undefined);
    loginAttempts.recordFailure.mockResolvedValue({
      failures: 5,
      blocked: true,
      retryAfterMs: 600_000,
    });

    const error = await controller
      .signIn(
        { email: 'ada@example.com', password: 'wrong password' },
        request,
        response,
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(429);
    expect((error as HttpException).getResponse()).toMatchObject({
      statusCode: 429,
      errorCode: 'too_many_login_attempts',
    });
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '600');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signInFailed,
        metadata: expect.objectContaining({ reason: 'locked_out' }),
      }),
    );
  });

  it('refuses a correct password during a lockout', async () => {
    const {
      controller,
      credentials,
      loginAttempts,
      events,
      request,
      response,
      setHeader,
    } = createController();
    loginAttempts.status.mockResolvedValue({
      failures: 5,
      blocked: true,
      retryAfterMs: 300_000,
    });

    const error = await controller
      .signIn(
        { email: 'ada@example.com', password: 'correct horse' },
        request,
        response,
      )
      .catch((caught: unknown) => caught);

    expect((error as HttpException).getStatus()).toBe(429);
    expect(credentials.verify).not.toHaveBeenCalled();
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '300');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signInFailed,
        metadata: {
          email: 'ada@example.com',
          reason: 'locked_out',
          context: 'sign-in',
        },
      }),
    );
  });

  it('answers 429 when many accounts failed from one address', async () => {
    const {
      controller,
      credentials,
      loginAttempts,
      request,
      response,
      setHeader,
    } = createController();
    loginAttempts.stuffingStatus.mockResolvedValue({
      accounts: 10,
      blocked: true,
      retryAfterMs: 1_800_000,
    });

    const error = await controller
      .signIn(
        { email: 'ada@example.com', password: 'correct horse' },
        request,
        response,
      )
      .catch((caught: unknown) => caught);

    expect((error as HttpException).getStatus()).toBe(429);
    expect(credentials.verify).not.toHaveBeenCalled();
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '1800');
  });

  it('ends the browser session', async () => {
    const { controller, signInService, events, request } = createController();

    await expect(
      controller.signOut(request, sessionRecord),
    ).resolves.toBeUndefined();
    expect(signInService.signOut).toHaveBeenCalledOnce();
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signOut,
        userId: 'user',
        ip: '203.0.113.7',
      }),
    );
  });

  it('ends a browser session even without one', async () => {
    const { controller, events, request } = createController();

    await controller.signOut(request, null);

    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signOut,
        userId: undefined,
      }),
    );
  });

  it('ends every session of the signed-in user', async () => {
    const { controller, signInService, events, request } = createController();

    await expect(
      controller.signOutEverywhere(user, request),
    ).resolves.toBeUndefined();
    expect(signInService.signOutEverywhere).toHaveBeenCalledWith('user');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.signOutEverywhere,
        userId: 'user',
        ip: '203.0.113.7',
      }),
    );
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

  it('lists the newest security events of the user', async () => {
    const { controller, securityEvents } = createController();
    const history = [
      { id: 'event', type: SecurityEventType.signInSucceeded, userId: 'user' },
    ];
    securityEvents.listForUser.mockResolvedValue(history);

    await expect(controller.listSecurityEvents(user)).resolves.toEqual({
      events: history,
    });
    expect(securityEvents.listForUser).toHaveBeenCalledWith('user');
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
    const {
      controller,
      credentials,
      signInService,
      notifications,
      request,
      response,
    } = createController();
    credentials.verify.mockResolvedValue(user);
    signInService.signIn.mockResolvedValue({ session: { mfa: 'pending' } });

    await expect(
      controller.signIn(
        {
          email: 'ada@example.com',
          password: 'correct horse',
        },
        request,
        response,
      ),
    ).resolves.toEqual({ user, mfaRequired: true });
    // The password was right, so the account hears about the client even
    // though the second factor is still pending.
    expect(notifications.notifyNewSignIn).toHaveBeenCalledWith(user, {
      ip: '203.0.113.7',
      userAgent: null,
    });
  });

  it('issues a token pair to a token client', async () => {
    const {
      controller,
      credentials,
      tokens,
      notifications,
      request,
      response,
    } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockResolvedValue(pair);

    await expect(
      controller.issueTokens(
        {
          email: 'ada@example.com',
          password: 'correct horse',
        } as never,
        request,
        response,
      ),
    ).resolves.toBe(pair);
    expect(tokens.issue).toHaveBeenCalledWith('user', {
      method: 'password',
      claims: { amr: ['pwd'] },
      secondFactor: undefined,
    });
    expect(notifications.notifyNewSignIn).toHaveBeenCalledWith(user, {
      ip: '203.0.113.7',
      userAgent: null,
    });
  });

  it('passes a second factor when the token client includes one', async () => {
    const { controller, credentials, tokens, request, response } =
      createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockResolvedValue(pair);

    await controller.issueTokens(
      {
        email: 'ada@example.com',
        password: 'correct horse',
        code: '123456',
      } as never,
      request,
      response,
    );

    expect(tokens.issue).toHaveBeenCalledWith('user', {
      method: 'password',
      claims: { amr: ['pwd'] },
      secondFactor: { code: '123456', recoveryCode: undefined },
    });
  });

  it('returns mfaRequired for token clients when MFA is needed', async () => {
    const {
      controller,
      credentials,
      tokens,
      notifications,
      request,
      response,
    } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockRejectedValue({ code: 'mfa_required' });

    await expect(
      controller.issueTokens(
        {
          email: 'ada@example.com',
          password: 'correct horse',
        } as never,
        request,
        response,
      ),
    ).resolves.toEqual({
      mfaRequired: true,
      methods: ['totp', 'recovery-code'],
    });
    expect(notifications.notifyNewSignIn).not.toHaveBeenCalled();
  });

  it('rethrows unexpected token issuance errors', async () => {
    const { controller, credentials, tokens, request, response } =
      createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockRejectedValue(new Error('boom'));

    await expect(
      controller.issueTokens(
        {
          email: 'ada@example.com',
          password: 'correct horse',
        } as never,
        request,
        response,
      ),
    ).rejects.toThrow('boom');
  });

  it('rejects a token request with a wrong password', async () => {
    const { controller, credentials, tokens, request, response } =
      createController();
    credentials.verify.mockResolvedValue(undefined);

    await expect(
      controller.issueTokens(
        {
          email: 'ada@example.com',
          password: 'wrong password',
        },
        request,
        response,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('answers the token route with 429 during a lockout', async () => {
    const { controller, loginAttempts, request, response, setHeader } =
      createController();
    loginAttempts.status.mockResolvedValue({
      failures: 5,
      blocked: true,
      retryAfterMs: 60_000,
    });

    const error = await controller
      .issueTokens(
        { email: 'ada@example.com', password: 'correct horse' },
        request,
        response,
      )
      .catch((caught: unknown) => caught);

    expect((error as HttpException).getStatus()).toBe(429);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '60');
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

  it('starts a password reset for any address', async () => {
    const { controller, accountMail, request, response } = createController();

    await expect(
      controller.forgotPassword(
        { email: 'ada@example.com' },
        request,
        response,
      ),
    ).resolves.toBeUndefined();
    expect(accountMail.requestPasswordReset).toHaveBeenCalledWith(
      'ada@example.com',
    );
  });

  it('refuses a password reset request during a lockout', async () => {
    const { controller, accountMail, loginAttempts, request, response } =
      createController();
    loginAttempts.status.mockResolvedValue({
      failures: 5,
      blocked: true,
      retryAfterMs: 120_000,
    });

    await expect(
      controller.forgotPassword(
        { email: 'ada@example.com' },
        request,
        response,
      ),
    ).rejects.toBeInstanceOf(HttpException);
    expect(accountMail.requestPasswordReset).not.toHaveBeenCalled();
  });

  it('refuses a sign-up during a lockout', async () => {
    const { controller, credentials, loginAttempts, request, response } =
      createController();
    loginAttempts.status.mockResolvedValue({
      failures: 5,
      blocked: true,
      retryAfterMs: 120_000,
    });

    await expect(
      controller.signUp(
        { email: 'ada@example.com', password: 'correct horse' },
        request,
        response,
      ),
    ).rejects.toBeInstanceOf(HttpException);
    expect(credentials.register).not.toHaveBeenCalled();
  });

  it('sets a new password from a reset link', async () => {
    const { controller, accountMail, events, request } = createController();
    accountMail.resetPassword.mockResolvedValue(resetResult);

    await expect(
      controller.resetPassword(
        { token: 'reset', password: 'new password' },
        request,
      ),
    ).resolves.toBeUndefined();
    expect(accountMail.resetPassword).toHaveBeenCalledWith(
      'reset',
      'new password',
    );
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.passwordReset,
        userId: 'user',
        ip: '203.0.113.7',
      }),
    );
  });

  it('rejects an unknown or expired reset link', async () => {
    const { controller, accountMail, events, request } = createController();
    accountMail.resetPassword.mockResolvedValue(null);

    await expect(
      controller.resetPassword(
        { token: 'used', password: 'new password' },
        request,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('changes the password and keeps the current session', async () => {
    const { controller, credentials, sessions, events, request } =
      createController();

    await expect(
      controller.changePassword(
        {
          currentPassword: 'correct horse',
          newPassword: 'correct horse battery staple',
        },
        user,
        sessionRecord,
        request,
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
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.passwordChanged,
        userId: 'user',
        ip: '203.0.113.7',
      }),
    );
  });

  it('changes the password for a bearer client without a session', async () => {
    const { controller, credentials, sessions, request } = createController();

    await controller.changePassword(
      {
        currentPassword: 'correct horse',
        newPassword: 'correct horse battery staple',
      },
      user,
      { sub: 'user', roles: ['customer'] },
      request,
    );

    expect(credentials.changePassword).toHaveBeenCalled();
    expect(sessions.revokeAll).toHaveBeenCalledWith('user', undefined);
  });

  it('leaves the sessions alone when the current password is wrong', async () => {
    const { controller, credentials, sessions, request } = createController();
    credentials.changePassword.mockRejectedValue(
      new UnauthorizedException('Invalid current password'),
    );

    await expect(
      controller.changePassword(
        { currentPassword: 'wrong', newPassword: 'new password' },
        user,
        sessionRecord,
        request,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(sessions.revokeAll).not.toHaveBeenCalled();
  });
});
