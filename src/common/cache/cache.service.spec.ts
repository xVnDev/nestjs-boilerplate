import { createCache } from 'cache-manager';
import { CacheService } from './cache.service.js';

const createService = () => new CacheService(createCache());

describe('CacheService', () => {
  it('runs the factory once for concurrent reads of the same key', async () => {
    const service = createService();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const factory = vi.fn(async () => {
      await gate;
      return 'value';
    });

    const pending = [
      service.getOrSet('key', factory),
      service.getOrSet('key', factory),
      service.getOrSet('key', factory),
    ];
    release();

    await expect(Promise.all(pending)).resolves.toEqual([
      'value',
      'value',
      'value',
    ]);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('serves later reads from the cache', async () => {
    const service = createService();
    const factory = vi.fn().mockResolvedValue('value');

    await expect(service.getOrSet('key', factory)).resolves.toBe('value');
    await expect(service.getOrSet('key', factory)).resolves.toBe('value');

    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('keeps different keys independent', async () => {
    const service = createService();
    const first = vi.fn().mockResolvedValue('first');
    const second = vi.fn().mockResolvedValue('second');

    await expect(service.getOrSet('first', first)).resolves.toBe('first');
    await expect(service.getOrSet('second', second)).resolves.toBe('second');

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('rejects every waiter when the factory fails, then retries', async () => {
    const service = createService();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const failing = vi.fn(async () => {
      await gate;
      throw new Error('factory failed');
    });

    const pending = [
      service.getOrSet('key', failing),
      service.getOrSet('key', failing),
    ];
    release();

    const results = await Promise.allSettled(pending);
    expect(results.map((result) => result.status)).toEqual([
      'rejected',
      'rejected',
    ]);
    expect(failing).toHaveBeenCalledTimes(1);

    const retry = vi.fn().mockResolvedValue('value');
    await expect(service.getOrSet('key', retry)).resolves.toBe('value');
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('honours the per-call TTL', async () => {
    vi.useFakeTimers();

    try {
      const service = createService();
      const factory = vi.fn().mockResolvedValue('value');

      await service.getOrSet('key', factory, 1_000);
      vi.setSystemTime(Date.now() + 1_001);
      await service.getOrSet('key', factory, 1_000);

      expect(factory).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads, writes and deletes entries directly', async () => {
    const service = createService();

    await expect(service.set('key', 'value')).resolves.toBe('value');
    await expect(service.get('key')).resolves.toBe('value');
    await expect(service.del('key')).resolves.toBe(true);
    await expect(service.get('key')).resolves.toBeUndefined();
  });
});
