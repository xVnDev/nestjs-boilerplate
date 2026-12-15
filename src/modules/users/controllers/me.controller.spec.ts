import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import {
  SECURITY_EVENT,
  SecurityEventType,
} from '../../auth/events/security-events.js';
import type { User } from '../users.types.js';
import { MeController } from './me.controller.js';

const request = {
  ip: '203.0.113.7',
  headers: { 'user-agent': 'vitest' },
} as unknown as Request;

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: true,
  roles: ['customer'],
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const updated: User = {
  ...user,
  email: 'new@example.com',
  emailVerified: false,
};

const create = () => {
  const users = {
    updateEmail: vi.fn().mockResolvedValue(true),
    findById: vi.fn().mockResolvedValue(updated),
    deleteAccount: vi.fn().mockResolvedValue(true),
  };
  const credentials = {
    verifyCurrentPassword: vi.fn().mockResolvedValue(true),
  };
  const signIn = { signOutEverywhere: vi.fn() };
  const mfa = { disable: vi.fn() };
  const passkeys = {
    listPasskeys: vi.fn().mockResolvedValue([{ id: 'passkey' }]),
    removePasskey: vi.fn().mockResolvedValue(true),
  };
  const apiKeys = { revokeAllForUser: vi.fn().mockResolvedValue(2) };
  const events = { emit: vi.fn() };
  const controller = new MeController(
    users as never,
    credentials as never,
    signIn as never,
    mfa as never,
    passkeys as never,
    apiKeys as never,
    events as unknown as EventEmitter2,
  );

  return {
    controller,
    users,
    credentials,
    signIn,
    mfa,
    passkeys,
    apiKeys,
    events,
  };
};

describe('MeController', () => {
  it('returns the signed-in account', () => {
    const { controller } = create();

    expect(controller.find(user)).toBe(user);
  });

  it('updates the email after a password check and MFA-verified access', async () => {
    const { controller, users, credentials, events } = create();

    await expect(
      controller.updateEmail(
        user,
        { email: 'new@example.com', currentPassword: 'correct horse' },
        request,
      ),
    ).resolves.toMatchObject({
      email: 'new@example.com',
      emailVerified: false,
    });
    expect(credentials.verifyCurrentPassword).toHaveBeenCalledWith(
      'user',
      'correct horse',
    );
    expect(users.updateEmail).toHaveBeenCalledWith('user', 'new@example.com');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.emailChanged,
        userId: 'user',
        ip: '203.0.113.7',
        userAgent: 'vitest',
        metadata: {
          email: 'new@example.com',
          previousEmail: 'ada@example.com',
        },
      }),
    );
  });

  it('answers 401 without touching the address for a wrong password', async () => {
    const { controller, users, credentials, events } = create();
    credentials.verifyCurrentPassword.mockResolvedValue(false);

    await expect(
      controller.updateEmail(
        user,
        { email: 'new@example.com', currentPassword: 'wrong password' },
        request,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(users.updateEmail).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('answers a generic 409 for an address another account holds', async () => {
    const { controller, users, events } = create();
    users.updateEmail.mockResolvedValue(false);

    const error = await controller
      .updateEmail(
        user,
        { email: 'taken@example.com', currentPassword: 'correct horse' },
        request,
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toEqual({
      statusCode: 409,
      message: 'Email address unavailable',
      error: 'Conflict',
    });
    expect(users.findById).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('deletes the account after ending every credential and strips the row', async () => {
    const {
      controller,
      users,
      credentials,
      signIn,
      mfa,
      passkeys,
      apiKeys,
      events,
    } = create();
    const body = {
      password: 'correct horse',
      confirmation: 'DELETE' as const,
    };

    await expect(
      controller.deleteAccount(user, body, request),
    ).resolves.toBeUndefined();

    expect(credentials.verifyCurrentPassword).toHaveBeenCalledWith(
      'user',
      'correct horse',
    );
    expect(signIn.signOutEverywhere).toHaveBeenCalledWith('user');
    expect(mfa.disable).toHaveBeenCalledWith('user');
    expect(passkeys.removePasskey).toHaveBeenCalledWith('user', 'passkey');
    expect(apiKeys.revokeAllForUser).toHaveBeenCalledWith('user');
    expect(users.deleteAccount).toHaveBeenCalledWith('user');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.accountDeleted,
        userId: 'user',
        metadata: { apiKeysRevoked: 2 },
      }),
    );
  });

  it('answers 401 for a wrong password and leaves the account alone', async () => {
    const { controller, users, credentials, signIn, mfa, passkeys, apiKeys } =
      create();
    credentials.verifyCurrentPassword.mockResolvedValue(false);

    await expect(
      controller.deleteAccount(
        user,
        { password: 'wrong password', confirmation: 'DELETE' },
        request,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(signIn.signOutEverywhere).not.toHaveBeenCalled();
    expect(mfa.disable).not.toHaveBeenCalled();
    expect(passkeys.removePasskey).not.toHaveBeenCalled();
    expect(apiKeys.revokeAllForUser).not.toHaveBeenCalled();
    expect(users.deleteAccount).not.toHaveBeenCalled();
  });
});
