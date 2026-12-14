import { Logger } from '@nestjs/common';
import type { Mailer } from '@nestjs/mail';
import type { CacheService } from '../../../common/cache/cache.service.js';
import { AccountLockedMail } from '../../../mail/mails/account-locked.mail.js';
import { ApiKeyCreatedMail } from '../../../mail/mails/api-key-created.mail.js';
import { EmailChangedOldMail } from '../../../mail/mails/email-changed-old.mail.js';
import { EmailChangedMail } from '../../../mail/mails/email-changed.mail.js';
import { NewSignInMail } from '../../../mail/mails/new-sign-in.mail.js';
import { PasswordChangedMail } from '../../../mail/mails/password-changed.mail.js';
import {
  ACCOUNT_LOCKED_COOLDOWN_MS,
  NEW_SIGN_IN_COOLDOWN_MS,
  SecurityNotificationsService,
} from './security-notifications.service.js';

const user = { id: 'user', email: 'ada@example.com' };
const client = { ip: '203.0.113.7', userAgent: 'Firefox/128.0' };

const create = () => {
  const mailer = { send: vi.fn() };
  const cache = { get: vi.fn(), set: vi.fn() };
  mailer.send.mockResolvedValue(undefined);
  cache.get.mockResolvedValue(undefined);
  cache.set.mockResolvedValue(true);
  const notifications = new SecurityNotificationsService(
    mailer as unknown as Mailer,
    cache as unknown as CacheService,
  );

  return { notifications, mailer, cache };
};

const keyPattern = /^auth:new-sign-in:user:[0-9a-f]{64}$/;

describe('SecurityNotificationsService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends every notice in the account locale', async () => {
    const { notifications, mailer } = create();
    const localized = { ...user, locale: 'vi' };

    await notifications.notifyNewSignIn(localized, client);
    await notifications.notifyAccountLocked(localized);
    await notifications.notifyApiKeyCreated(localized, 'key');
    await notifications.notifyPasswordChanged(localized);
    await notifications.notifyEmailChanged(localized, 'old@example.com');

    expect(mailer.send).toHaveBeenCalledTimes(6);
    for (const [, options] of mailer.send.mock.calls) {
      expect(options).toMatchObject({ locale: 'vi' });
    }
  });

  it('warns the account the first time a client signs in', async () => {
    const { notifications, mailer, cache } = create();

    await expect(notifications.notifyNewSignIn(user, client)).resolves.toEqual({
      sent: true,
    });

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(mailer.send).toHaveBeenCalledWith(NewSignInMail, {
      to: 'ada@example.com',
      data: {
        email: 'ada@example.com',
        ip: '203.0.113.7',
        userAgent: 'Firefox/128.0',
        at: expect.any(Date),
      },
    });

    const [key, value, ttl] = cache.set.mock.calls[0];
    expect(key).toMatch(keyPattern);
    expect(value).toBe(true);
    expect(ttl).toBe(NEW_SIGN_IN_COOLDOWN_MS);
    expect(ttl).toBe(24 * 60 * 60 * 1_000);
  });

  it('keeps the raw address and user agent out of the cache key', async () => {
    const { notifications, cache } = create();

    await notifications.notifyNewSignIn(user, client);

    const [key] = cache.set.mock.calls[0];
    expect(key).not.toContain('203.0.113.7');
    expect(key).not.toContain('Firefox');
  });

  it('does not warn again inside the day', async () => {
    const { notifications, mailer, cache } = create();
    cache.get.mockResolvedValue(true);

    await expect(notifications.notifyNewSignIn(user, client)).resolves.toEqual({
      sent: false,
    });

    expect(mailer.send).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('treats another user agent as another client', async () => {
    const { notifications, mailer, cache } = create();

    await notifications.notifyNewSignIn(user, client);
    await notifications.notifyNewSignIn(user, {
      ...client,
      userAgent: 'Chrome/140.0',
    });

    expect(mailer.send).toHaveBeenCalledTimes(2);

    const [first, second] = cache.set.mock.calls;
    expect(first[0]).not.toBe(second[0]);
  });

  it('treats an unknown address and user agent as one client', async () => {
    const { notifications, mailer, cache } = create();

    await expect(
      notifications.notifyNewSignIn(user, { ip: null, userAgent: null }),
    ).resolves.toEqual({ sent: true });

    expect(mailer.send).toHaveBeenCalledWith(NewSignInMail, {
      to: 'ada@example.com',
      data: {
        email: 'ada@example.com',
        ip: null,
        userAgent: null,
        at: expect.any(Date),
      },
    });
    expect(cache.set.mock.calls[0][0]).toMatch(keyPattern);
  });

  it('sends the notice when the cache read fails', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const { notifications, mailer, cache } = create();
    cache.get.mockRejectedValue(new Error('redis down'));

    await expect(notifications.notifyNewSignIn(user, client)).resolves.toEqual({
      sent: true,
    });

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(cache.set).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      'Could not read the security notice key of user user',
      expect.stringContaining('redis down'),
    );
  });

  it('sends the notice when the cache read fails without an Error', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const { notifications, mailer, cache } = create();
    cache.get.mockRejectedValue('redis down');

    await notifications.notifyNewSignIn(user, client);

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      'Could not read the security notice key of user user',
      'redis down',
    );
  });

  it('answers without a notice when the mail fails', async () => {
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { notifications, mailer, cache } = create();
    mailer.send.mockRejectedValue(new Error('smtp down'));

    await expect(notifications.notifyNewSignIn(user, client)).resolves.toEqual({
      sent: false,
    });

    expect(cache.set).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(
      'Could not send a security notice to user user',
      expect.stringContaining('smtp down'),
    );
  });

  it('answers without a notice when the mail fails without an Error', async () => {
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const { notifications, mailer } = create();
    mailer.send.mockRejectedValue('smtp down');

    await notifications.notifyNewSignIn(user, client);

    expect(error).toHaveBeenCalledWith(
      'Could not send a security notice to user user',
      'smtp down',
    );
  });

  it('counts the notice as sent when the cache write fails', async () => {
    const warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const { notifications, mailer, cache } = create();
    cache.set.mockRejectedValue(new Error('redis down'));

    await expect(notifications.notifyNewSignIn(user, client)).resolves.toEqual({
      sent: true,
    });

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      'Could not store the security notice key of user user',
      expect.stringContaining('redis down'),
    );
  });

  it('warns a lockout once an hour', async () => {
    const { notifications, mailer, cache } = create();

    await expect(notifications.notifyAccountLocked(user)).resolves.toEqual({
      sent: true,
    });

    expect(mailer.send).toHaveBeenCalledWith(AccountLockedMail, {
      to: 'ada@example.com',
      data: { email: 'ada@example.com' },
    });
    expect(cache.set).toHaveBeenCalledWith(
      'auth:account-locked:user',
      true,
      ACCOUNT_LOCKED_COOLDOWN_MS,
    );
    expect(ACCOUNT_LOCKED_COOLDOWN_MS).toBe(60 * 60 * 1_000);
  });

  it('does not warn the same lockout twice inside the hour', async () => {
    const { notifications, mailer, cache } = create();
    cache.get.mockResolvedValue(true);

    await expect(notifications.notifyAccountLocked(user)).resolves.toEqual({
      sent: false,
    });

    expect(mailer.send).not.toHaveBeenCalled();
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('mails the account when it creates an API key', async () => {
    const { notifications, mailer } = create();

    await expect(
      notifications.notifyApiKeyCreated(user, '0123456789abcdef'),
    ).resolves.toEqual({ sent: true });

    expect(mailer.send).toHaveBeenCalledWith(ApiKeyCreatedMail, {
      to: 'ada@example.com',
      data: { email: 'ada@example.com', keyId: '0123456789abcdef' },
    });
  });

  it('mails the account when the key id is unknown', async () => {
    const { notifications, mailer } = create();

    await notifications.notifyApiKeyCreated(user);

    expect(mailer.send).toHaveBeenCalledWith(ApiKeyCreatedMail, {
      to: 'ada@example.com',
      data: { email: 'ada@example.com', keyId: undefined },
    });
  });

  it('mails a password change', async () => {
    const { notifications, mailer } = create();

    await expect(notifications.notifyPasswordChanged(user)).resolves.toEqual({
      sent: true,
    });

    expect(mailer.send).toHaveBeenCalledWith(PasswordChangedMail, {
      to: 'ada@example.com',
      data: { email: 'ada@example.com' },
    });
  });

  it('mails an address change at the new address only without the old one', async () => {
    const { notifications, mailer } = create();

    await expect(notifications.notifyEmailChanged(user)).resolves.toEqual({
      sent: true,
    });

    expect(mailer.send).toHaveBeenCalledOnce();
    expect(mailer.send).toHaveBeenCalledWith(EmailChangedMail, {
      to: 'ada@example.com',
      data: { email: 'ada@example.com' },
    });
  });

  it('mails an address change at the old address too', async () => {
    const { notifications, mailer } = create();

    await expect(
      notifications.notifyEmailChanged(user, 'old@example.com'),
    ).resolves.toEqual({ sent: true });

    expect(mailer.send).toHaveBeenCalledWith(EmailChangedMail, {
      to: 'ada@example.com',
      data: { email: 'ada@example.com' },
    });
    expect(mailer.send).toHaveBeenCalledWith(EmailChangedOldMail, {
      to: 'old@example.com',
      data: { email: 'old@example.com', newEmail: 'ada@example.com' },
    });
  });

  it('does not mail the old address when it is the new one', async () => {
    const { notifications, mailer } = create();

    await notifications.notifyEmailChanged(user, 'ada@example.com');

    expect(mailer.send).toHaveBeenCalledOnce();
  });

  it('still mails the new address when the old one fails', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { notifications, mailer } = create();
    mailer.send
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('smtp down'));

    await expect(
      notifications.notifyEmailChanged(user, 'old@example.com'),
    ).resolves.toEqual({ sent: true });

    expect(mailer.send).toHaveBeenCalledTimes(2);
  });
});
