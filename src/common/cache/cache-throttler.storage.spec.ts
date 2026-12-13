import { createCache } from 'cache-manager';
import { CacheThrottlerStorage } from './cache-throttler.storage.js';
import { CacheService } from './cache.service.js';

const WINDOW = 60_000;

const createStorage = () =>
  new CacheThrottlerStorage(new CacheService(createCache()));

describe('CacheThrottlerStorage', () => {
  it('counts requests until the limit', async () => {
    const storage = createStorage();

    await expect(
      storage.increment('client', WINDOW, 2, 0, 'default'),
    ).resolves.toEqual({
      totalHits: 1,
      timeToExpire: 60,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
    await expect(
      storage.increment('client', WINDOW, 2, 0, 'default'),
    ).resolves.toMatchObject({ totalHits: 2, isBlocked: false });
    await expect(
      storage.increment('client', WINDOW, 2, 0, 'default'),
    ).resolves.toEqual({
      totalHits: 3,
      timeToExpire: 60,
      isBlocked: true,
      // Without a block duration, the refusal lasts until the window ends.
      timeToBlockExpire: 60,
    });
  });

  it('keeps refusing a client for the block duration', async () => {
    vi.useFakeTimers();

    try {
      const storage = createStorage();

      await storage.increment('client', WINDOW, 1, 30_000, 'default');
      const blocked = await storage.increment(
        'client',
        WINDOW,
        1,
        30_000,
        'default',
      );

      expect(blocked).toMatchObject({
        totalHits: 2,
        isBlocked: true,
        timeToBlockExpire: 30,
      });

      vi.setSystemTime(Date.now() + 10_000);

      // While blocked, requests are refused without extending the block.
      await expect(
        storage.increment('client', WINDOW, 1, 30_000, 'default'),
      ).resolves.toMatchObject({
        totalHits: 2,
        isBlocked: true,
        timeToBlockExpire: 20,
      });

      vi.setSystemTime(Date.now() + 20_001);

      // The block is over: the client gets a fresh budget.
      await expect(
        storage.increment('client', WINDOW, 1, 30_000, 'default'),
      ).resolves.toMatchObject({
        totalHits: 1,
        isBlocked: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a block that outlives the window that started it', async () => {
    vi.useFakeTimers();

    try {
      const storage = createStorage();

      await storage.increment('client', 1_000, 1, 5_000, 'default');
      await storage.increment('client', 1_000, 1, 5_000, 'default');

      // The one-second window is over, but the five-second block is not.
      vi.setSystemTime(Date.now() + 2_000);

      await expect(
        storage.increment('client', 1_000, 1, 5_000, 'default'),
      ).resolves.toMatchObject({
        isBlocked: true,
        timeToBlockExpire: 3,
      });

      vi.setSystemTime(Date.now() + 3_001);

      await expect(
        storage.increment('client', 1_000, 1, 5_000, 'default'),
      ).resolves.toMatchObject({
        totalHits: 1,
        isBlocked: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts a new window when the previous one ends', async () => {
    vi.useFakeTimers();

    try {
      const storage = createStorage();

      await storage.increment('client', 1_000, 2, 0, 'default');
      await storage.increment('client', 1_000, 2, 0, 'default');
      await expect(
        storage.increment('client', 1_000, 2, 0, 'default'),
      ).resolves.toMatchObject({ isBlocked: true });

      vi.setSystemTime(Date.now() + 1_001);

      await expect(
        storage.increment('client', 1_000, 2, 0, 'default'),
      ).resolves.toMatchObject({
        totalHits: 1,
        isBlocked: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('counts each throttler and client separately', async () => {
    const storage = createStorage();

    await storage.increment('client', WINDOW, 1, 0, 'default');
    await storage.increment('client', WINDOW, 1, 0, 'account');

    await expect(
      storage.increment('client', WINDOW, 1, 0, 'default'),
    ).resolves.toMatchObject({ isBlocked: true });
    await expect(
      storage.increment('other-client', WINDOW, 1, 0, 'default'),
    ).resolves.toMatchObject({ totalHits: 1, isBlocked: false });
  });

  it('shares the counters through the cache between instances', async () => {
    const cache = new CacheService(createCache());
    const first = new CacheThrottlerStorage(cache);
    const second = new CacheThrottlerStorage(cache);

    await first.increment('client', WINDOW, 2, 0, 'default');

    await expect(
      second.increment('client', WINDOW, 2, 0, 'default'),
    ).resolves.toMatchObject({ totalHits: 2, isBlocked: false });
    await expect(
      first.increment('client', WINDOW, 2, 0, 'default'),
    ).resolves.toMatchObject({ totalHits: 3, isBlocked: true });
  });
});
