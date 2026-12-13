import type { SecurityEventEntity } from '../entities/security-event.entity.js';
import type { SecurityEventsRepository } from './security-events.repository.js';
import {
  redacted,
  redactMetadata,
  SecurityEventsService,
} from './security-events.service.js';

const create = () => {
  const events = {
    record: vi.fn(),
    listForUser: vi.fn(),
    purgeOlderThan: vi.fn(),
  };
  const service = new SecurityEventsService(
    events as unknown as SecurityEventsRepository,
  );

  return { service, events };
};

describe('redactMetadata', () => {
  it('replaces credentials at every depth and keeps the rest', () => {
    const metadata = {
      method: 'password',
      password: 'correct horse battery staple',
      nested: {
        refreshToken: 'refresh',
        userAgent: 'vitest',
        items: [{ apiKey: 'key', label: 'first' }],
      },
    };

    expect(redactMetadata(metadata)).toEqual({
      method: 'password',
      password: redacted,
      nested: {
        refreshToken: redacted,
        userAgent: 'vitest',
        items: [{ apiKey: redacted, label: 'first' }],
      },
    });
  });

  it('matches keys in any case and with separators', () => {
    expect(
      redactMetadata({
        Password: 'one',
        password_hash: 'two',
        'x-api-key': 'three',
        Authorization: 'four',
        cookie: 'five',
        credential: 'six',
        session_id: 'seven',
      }),
    ).toEqual({
      Password: redacted,
      password_hash: redacted,
      'x-api-key': redacted,
      Authorization: redacted,
      cookie: redacted,
      credential: redacted,
      session_id: redacted,
    });
  });

  it('turns dates into ISO strings so the value stays JSON', () => {
    expect(
      redactMetadata({ at: new Date('2026-12-13T00:00:00.000Z') }),
    ).toEqual({ at: '2026-12-13T00:00:00.000Z' });
  });

  it('leaves the caller object untouched', () => {
    const metadata = { password: 'secret', method: 'password' };

    redactMetadata(metadata);

    expect(metadata.password).toBe('secret');
  });
});

describe('SecurityEventsService', () => {
  it('records an event with the optional columns defaulted and the secrets removed', async () => {
    const { service, events } = create();

    await service.record({
      type: 'auth.sign_in.failed',
      metadata: { password: 'secret', email: 'ada@example.com' },
    });

    expect(events.record).toHaveBeenCalledWith({
      userId: null,
      type: 'auth.sign_in.failed',
      ip: null,
      userAgent: null,
      metadata: { password: redacted, email: 'ada@example.com' },
    });
  });

  it('leaves metadata NULL when the caller gave none', async () => {
    const { service, events } = create();

    await service.record({ type: 'auth.sign_out', userId: 'user' });

    expect(events.record).toHaveBeenCalledWith({
      userId: 'user',
      type: 'auth.sign_out',
      ip: null,
      userAgent: null,
      metadata: null,
    });
  });

  it('keeps the client columns it was given', async () => {
    const { service, events } = create();

    await service.record({
      type: 'auth.sign_in.succeeded',
      userId: 'user',
      ip: '203.0.113.7',
      userAgent: 'vitest',
    });

    expect(events.record).toHaveBeenCalledWith({
      userId: 'user',
      type: 'auth.sign_in.succeeded',
      ip: '203.0.113.7',
      userAgent: 'vitest',
      metadata: null,
    });
  });

  it('pages the history of one account with the default size', async () => {
    const { service, events } = create();
    const history = [] as SecurityEventEntity[];
    events.listForUser.mockResolvedValue(history);

    await expect(service.listForUser('user')).resolves.toBe(history);
    expect(events.listForUser).toHaveBeenCalledWith('user', 50);
  });

  it('passes a smaller page size through', async () => {
    const { service, events } = create();
    events.listForUser.mockResolvedValue([]);

    await service.listForUser('user', 10);

    expect(events.listForUser).toHaveBeenCalledWith('user', 10);
  });

  it('purges rows older than the cutoff', async () => {
    const { service, events } = create();
    const cutoff = new Date('2026-09-14T00:00:00.000Z');
    events.purgeOlderThan.mockResolvedValue(4);

    await expect(service.purgeOlderThan(cutoff)).resolves.toBe(4);
    expect(events.purgeOlderThan).toHaveBeenCalledWith(cutoff);
  });
});
