import {
  SecurityEventType,
  type SecurityEvent,
} from '../events/security-events.js';
import type { SecurityNotificationsService } from '../services/security-notifications.service.js';
import type { UsersRepository } from '../../users/users.repository.js';
import { AccountNotificationsListener } from './account-notifications.listener.js';

const user = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: true,
  roles: ['customer'] as const,
  locale: 'vi',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const create = () => {
  const users = { findById: vi.fn(), findByEmail: vi.fn() };
  const notifications = {
    notifyApiKeyCreated: vi.fn(),
    notifyPasswordChanged: vi.fn(),
    notifyEmailChanged: vi.fn(),
    notifyAccountLocked: vi.fn(),
  };
  users.findById.mockResolvedValue(user);
  users.findByEmail.mockResolvedValue(user);
  const listener = new AccountNotificationsListener(
    users as unknown as UsersRepository,
    notifications as unknown as SecurityNotificationsService,
  );

  return { listener, users, notifications };
};

describe('AccountNotificationsListener', () => {
  it('mails the account after a password change', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.passwordChanged,
      userId: 'user',
    });

    expect(users.findById).toHaveBeenCalledWith('user');
    expect(notifications.notifyPasswordChanged).toHaveBeenCalledWith(user);
  });

  it('mails the account after a password reset', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.passwordReset,
      userId: 'user',
    });

    expect(users.findById).toHaveBeenCalledWith('user');
    expect(notifications.notifyPasswordChanged).toHaveBeenCalledWith(user);
  });

  it('mails the new and the previous address after a change', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.emailChanged,
      userId: 'user',
      metadata: { email: 'new@example.com', previousEmail: 'ada@example.com' },
    });

    expect(users.findById).toHaveBeenCalledWith('user');
    expect(notifications.notifyEmailChanged).toHaveBeenCalledWith(
      user,
      'ada@example.com',
    );
  });

  it('mails only the new address when the event has no previous one', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.emailChanged,
      userId: 'user',
      metadata: { email: 'new@example.com', previousEmail: 42 },
    });

    expect(users.findById).toHaveBeenCalledWith('user');
    expect(notifications.notifyEmailChanged).toHaveBeenCalledWith(
      user,
      undefined,
    );
  });

  it.each([SecurityEventType.passwordChanged, SecurityEventType.emailChanged])(
    'ignores an event without an account (%s)',
    async (type) => {
      const { listener, users, notifications } = create();

      await listener.handle({ type });

      expect(users.findById).not.toHaveBeenCalled();
      expect(notifications.notifyPasswordChanged).not.toHaveBeenCalled();
      expect(notifications.notifyEmailChanged).not.toHaveBeenCalled();
    },
  );

  it('ignores an account that is gone', async () => {
    const { listener, users, notifications } = create();
    users.findById.mockResolvedValue(undefined);

    await listener.handle({
      type: SecurityEventType.passwordChanged,
      userId: 'missing',
    });

    expect(notifications.notifyPasswordChanged).not.toHaveBeenCalled();
  });

  it('mails the account after an API key is created', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.apiKeyCreated,
      userId: 'user',
      metadata: { apiKeyId: '0123456789abcdef' },
    });

    expect(users.findById).toHaveBeenCalledWith('user');
    expect(notifications.notifyApiKeyCreated).toHaveBeenCalledWith(
      user,
      '0123456789abcdef',
    );
  });

  it('mails the account when the event carries no key id', async () => {
    const { listener, notifications } = create();

    await listener.handle({
      type: SecurityEventType.apiKeyCreated,
      userId: 'user',
      metadata: { apiKeyId: 42 },
    } as unknown as SecurityEvent);

    expect(notifications.notifyApiKeyCreated).toHaveBeenCalledWith(
      user,
      undefined,
    );
  });

  it('ignores an API key event without an account', async () => {
    const { listener, users, notifications } = create();
    users.findById.mockResolvedValue(undefined);

    await listener.handle({
      type: SecurityEventType.apiKeyCreated,
      userId: 'missing',
    });

    expect(notifications.notifyApiKeyCreated).not.toHaveBeenCalled();
  });

  it('mails the account a lockout belongs to', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.signInFailed,
      metadata: { email: 'ada@example.com', reason: 'locked_out' },
    });

    expect(users.findByEmail).toHaveBeenCalledWith('ada@example.com');
    expect(notifications.notifyAccountLocked).toHaveBeenCalledWith(user);
  });

  it('ignores a failure that is not a lockout', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.signInFailed,
      metadata: { email: 'ada@example.com', reason: 'invalid_credentials' },
    });

    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(notifications.notifyAccountLocked).not.toHaveBeenCalled();
  });

  it('does not mail an address that has no account', async () => {
    const { listener, users, notifications } = create();
    users.findByEmail.mockResolvedValue(undefined);

    await listener.handle({
      type: SecurityEventType.signInFailed,
      metadata: { email: 'unknown@example.com', reason: 'locked_out' },
    });

    expect(notifications.notifyAccountLocked).not.toHaveBeenCalled();
  });

  it('ignores a lockout event without an address', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.signInFailed,
      metadata: { reason: 'locked_out' },
    });

    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(notifications.notifyAccountLocked).not.toHaveBeenCalled();
  });

  it('ignores a lockout event with a non-text address', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.signInFailed,
      metadata: { email: 42, reason: 'locked_out' },
    } as unknown as SecurityEvent);

    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(notifications.notifyAccountLocked).not.toHaveBeenCalled();
  });

  it('ignores every other event', async () => {
    const { listener, users, notifications } = create();

    await listener.handle({
      type: SecurityEventType.signOut,
      userId: 'user',
    });

    expect(users.findById).not.toHaveBeenCalled();
    expect(users.findByEmail).not.toHaveBeenCalled();
    expect(notifications.notifyApiKeyCreated).not.toHaveBeenCalled();
    expect(notifications.notifyPasswordChanged).not.toHaveBeenCalled();
    expect(notifications.notifyEmailChanged).not.toHaveBeenCalled();
    expect(notifications.notifyAccountLocked).not.toHaveBeenCalled();
  });
});
