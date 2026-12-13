import { Logger } from '@nestjs/common';
import { SecurityEventType } from '../events/security-events.js';
import type { SecurityEventsService } from '../services/security-events.service.js';
import { AuthSecurityListener } from './auth-security.listener.js';

const create = () => {
  const events = { record: vi.fn() };
  const listener = new AuthSecurityListener(
    events as unknown as SecurityEventsService,
  );

  return { listener, events };
};

describe('AuthSecurityListener', () => {
  let log: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes one audit row for the event', async () => {
    const { listener, events } = create();
    const event = {
      type: SecurityEventType.signInSucceeded,
      userId: 'user',
      ip: '203.0.113.7',
      userAgent: 'vitest',
      metadata: { method: 'password' },
    } as const;

    await listener.handle(event);

    expect(events.record).toHaveBeenCalledOnce();
    expect(events.record).toHaveBeenCalledWith(event);
  });

  it('logs the event with its client and the metadata redacted', async () => {
    const { listener } = create();

    await listener.handle({
      type: SecurityEventType.passwordChanged,
      userId: 'user',
      ip: '203.0.113.7',
      userAgent: 'vitest',
      metadata: {
        method: 'password',
        password: 'correct horse battery staple',
        token: 'refresh-token-value',
        hash: 'hash-value',
      },
    });

    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Security event recorded',
        type: SecurityEventType.passwordChanged,
        userId: 'user',
        ip: '203.0.113.7',
        userAgent: 'vitest',
        metadata: expect.objectContaining({
          method: 'password',
          password: '[redacted]',
          token: '[redacted]',
          hash: '[redacted]',
        }),
      }),
    );

    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain('correct horse battery staple');
    expect(logged).not.toContain('refresh-token-value');
    expect(logged).not.toContain('hash-value');
  });

  it('logs nulls when the event has no account, client or details', async () => {
    const { listener } = create();

    await listener.handle({ type: SecurityEventType.accountDeleted });

    expect(log).toHaveBeenCalledWith({
      message: 'Security event recorded',
      type: SecurityEventType.accountDeleted,
      userId: null,
      ip: null,
      userAgent: null,
      metadata: null,
    });
  });

  it('leaves the request alone when the write fails', async () => {
    const { listener, events } = create();
    events.record.mockRejectedValue(new Error('database down'));

    await expect(
      listener.handle({ type: SecurityEventType.signOut, userId: 'user' }),
    ).rejects.toThrow('database down');
    expect(log).not.toHaveBeenCalled();
  });
});
