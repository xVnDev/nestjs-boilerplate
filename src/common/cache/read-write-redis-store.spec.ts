import type { KeyvStoreAdapter, StoredData } from 'keyv';
import { EventEmitter } from 'node:events';
import { ReadWriteRedisStore } from './read-write-redis-store.js';

class FakeStore extends EventEmitter implements KeyvStoreAdapter {
  opts = {};

  namespace?: string;

  data = new Map<string, unknown>();

  calls: string[] = [];

  failing = false;

  constructor(entries: Record<string, unknown> = {}, failing = false) {
    super();
    this.failing = failing;
    for (const [key, value] of Object.entries(entries)) {
      this.data.set(key, value);
    }
  }

  async get<Value>(key: string): Promise<StoredData<Value> | undefined> {
    this.calls.push(`get ${key}`);
    if (this.failing) throw new Error('replica is unreachable');
    const value = this.data.get(key);
    return value === undefined ? undefined : ({ value } as StoredData<Value>);
  }

  async set(key: string, value: unknown, ttl?: number): Promise<boolean> {
    this.calls.push(`set ${key}${ttl ? ` ${ttl}` : ''}`);
    this.data.set(key, value);
    return true;
  }

  async delete(key: string): Promise<boolean> {
    this.calls.push(`delete ${key}`);
    return this.data.delete(key);
  }

  async clear(): Promise<void> {
    this.calls.push('clear');
    this.data.clear();
  }

  async disconnect(): Promise<void> {
    this.calls.push('disconnect');
  }
}

describe('ReadWriteRedisStore', () => {
  it('re-emits errors from the primary and every replica', () => {
    const primary = new FakeStore();
    const replica = new FakeStore();
    const store = new ReadWriteRedisStore(primary, [replica]);
    const listener = vi.fn();
    store.on('error', listener);
    const error = new Error('redis is down');

    primary.emit('error', error);
    replica.emit('error', error);

    expect(listener).toHaveBeenNthCalledWith(1, error);
    expect(listener).toHaveBeenNthCalledWith(2, error);
  });

  it('writes, deletes and clears only on the primary', async () => {
    const primary = new FakeStore();
    const replica = new FakeStore();
    const store = new ReadWriteRedisStore(primary, [replica]);

    await store.set('key', 'value', 1_000);
    await store.delete('key');
    await store.clear();

    expect(primary.calls).toEqual(['set key 1000', 'delete key', 'clear']);
    expect(replica.calls).toEqual([]);
  });

  it('spreads reads over the replicas in a round-robin', async () => {
    const primary = new FakeStore();
    const first = new FakeStore({ key: 'first' });
    const second = new FakeStore({ key: 'second' });
    const store = new ReadWriteRedisStore(primary, [first, second]);

    expect(await store.get('key')).toEqual({ value: 'first' });
    expect(await store.get('key')).toEqual({ value: 'second' });
    expect(await store.get('key')).toEqual({ value: 'first' });

    expect(primary.calls).toEqual([]);
  });

  it('goes straight to the primary on a replica miss instead of walking every replica', async () => {
    const primary = new FakeStore({ key: 'primary' });
    const first = new FakeStore();
    const second = new FakeStore();
    const store = new ReadWriteRedisStore(primary, [first, second]);

    expect(await store.get('key')).toEqual({ value: 'primary' });
    expect(first.calls).toEqual(['get key']);
    expect(second.calls).toEqual([]);
    expect(primary.calls).toEqual(['get key']);

    // The rotation still moves on, so the next read is served by the other replica.
    expect(await store.get('key')).toEqual({ value: 'primary' });
    expect(second.calls).toEqual(['get key']);
    expect(primary.calls).toEqual(['get key', 'get key']);
  });

  it('fails over to the next replica when one cannot be reached', async () => {
    const primary = new FakeStore({ key: 'primary' });
    const broken = new FakeStore({}, true);
    const healthy = new FakeStore({ key: 'healthy' });
    const store = new ReadWriteRedisStore(primary, [broken, healthy]);

    expect(await store.get('key')).toEqual({ value: 'healthy' });
    expect(broken.calls).toEqual(['get key']);
    expect(healthy.calls).toEqual(['get key']);
    expect(primary.calls).toEqual([]);
  });

  it('skips a failing replica for the cooldown window, then retries it', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(0));

    try {
      const primary = new FakeStore({ key: 'primary' });
      const broken = new FakeStore({}, true);
      const healthy = new FakeStore({ key: 'healthy' });
      const store = new ReadWriteRedisStore(primary, [broken, healthy]);

      // The first read fails on `broken` and falls over to `healthy`.
      expect(await store.get('key')).toEqual({ value: 'healthy' });
      expect(broken.calls).toHaveLength(1);

      // The rotation comes back to `broken`, but it is still cooling down.
      expect(await store.get('key')).toEqual({ value: 'healthy' });
      expect(broken.calls).toHaveLength(1);

      // Once the cooldown is over it is tried again.
      vi.advanceTimersByTime(30_000);
      broken.failing = false;
      broken.data.set('key', 'recovered');
      expect(await store.get('key')).toEqual({ value: 'recovered' });
      expect(broken.calls).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the primary when every replica is failing', async () => {
    const primary = new FakeStore({ key: 'primary' });
    const first = new FakeStore({}, true);
    const second = new FakeStore({}, true);
    const store = new ReadWriteRedisStore(primary, [first, second]);

    expect(await store.get('key')).toEqual({ value: 'primary' });
    expect(first.calls).toEqual(['get key']);
    expect(second.calls).toEqual(['get key']);
    expect(primary.calls).toEqual(['get key']);

    // While both replicas cool down, no replica is attempted at all.
    expect(await store.get('key')).toEqual({ value: 'primary' });
    expect(first.calls).toEqual(['get key']);
    expect(second.calls).toEqual(['get key']);
    expect(primary.calls).toEqual(['get key', 'get key']);
  });

  it('serves a miss when the primary cannot be reached', async () => {
    const primary = new FakeStore({}, true);
    const store = new ReadWriteRedisStore(primary);

    await expect(store.get('key')).resolves.toBeUndefined();
    expect(primary.calls).toEqual(['get key']);
  });

  it('disconnects the primary and every replica', async () => {
    const primary = new FakeStore();
    const first = new FakeStore();
    const second = new FakeStore();
    const store = new ReadWriteRedisStore(primary, [first, second]);

    await store.disconnect();

    expect(primary.calls).toEqual(['disconnect']);
    expect(first.calls).toEqual(['disconnect']);
    expect(second.calls).toEqual(['disconnect']);
  });
});
