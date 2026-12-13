import type { Repository } from 'typeorm';
import { SecurityEventEntity } from '../entities/security-event.entity.js';
import { SecurityEventsRepository } from './security-events.repository.js';

const create = () => {
  const repository = {
    insert: vi.fn(),
    find: vi.fn(),
    delete: vi.fn(),
  };
  const events = new SecurityEventsRepository(
    repository as unknown as Repository<SecurityEventEntity>,
  );

  return { events, repository };
};

describe('SecurityEventsRepository', () => {
  it('appends an event, defaulting the optional columns to NULL', async () => {
    const { events, repository } = create();

    await events.record({ type: 'auth.sign_in.succeeded' });

    expect(repository.insert).toHaveBeenCalledWith({
      userId: null,
      type: 'auth.sign_in.succeeded',
      ip: null,
      userAgent: null,
      metadata: null,
    });
  });

  it('appends every column the caller gave', async () => {
    const { events, repository } = create();
    const metadata = { method: 'password' };

    await events.record({
      userId: 'user',
      type: 'auth.sign_in.failed',
      ip: '203.0.113.7',
      userAgent: 'vitest',
      metadata,
    });

    expect(repository.insert).toHaveBeenCalledWith({
      userId: 'user',
      type: 'auth.sign_in.failed',
      ip: '203.0.113.7',
      userAgent: 'vitest',
      metadata,
    });
  });

  it('reads the newest events of one account', async () => {
    const { events, repository } = create();
    repository.find.mockResolvedValue([]);

    await expect(events.listForUser('user', 25)).resolves.toEqual([]);
    expect(repository.find).toHaveBeenCalledWith({
      where: { userId: 'user' },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 25,
    });
  });

  it('deletes everything older than the cutoff', async () => {
    const { events, repository } = create();
    const cutoff = new Date('2026-09-14T00:00:00.000Z');
    repository.delete.mockResolvedValue({ affected: 3 });

    await expect(events.purgeOlderThan(cutoff)).resolves.toBe(3);

    const [[criteria]] = repository.delete.mock.calls;
    expect(criteria.createdAt.type).toBe('lessThan');
    expect(criteria.createdAt.value).toBe(cutoff);
  });

  it('answers zero when the database reports no affected rows', async () => {
    const { events, repository } = create();
    repository.delete.mockResolvedValue({ affected: null });

    await expect(events.purgeOlderThan(new Date())).resolves.toBe(0);
  });
});
