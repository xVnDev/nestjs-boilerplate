import type { CacheService } from '../../../common/cache/cache.service.js';
import type { LoginAttemptsConfig } from '../../../config/login-attempts.config.js';
import { LoginAttemptsService } from './login-attempts.service.js';

const config = (
  overrides: Partial<LoginAttemptsConfig> = {},
): LoginAttemptsConfig => ({
  maxAttempts: 5,
  windowMs: 900_000,
  lockoutMs: 900_000,
  backoffBaseMs: 500,
  ...overrides,
});

const createService = (overrides: Partial<LoginAttemptsConfig> = {}) => {
  const cache = { get: vi.fn(), set: vi.fn(), del: vi.fn() };
  cache.get.mockResolvedValue(undefined);
  cache.set.mockResolvedValue(true);
  cache.del.mockResolvedValue(true);
  const service = new LoginAttemptsService(
    cache as unknown as CacheService,
    config(overrides),
  );

  return { service, cache };
};

const NOW = new Date('2026-12-13T12:00:00.000Z').getTime();

describe('LoginAttemptsService', () => {
  describe('key', () => {
    it('normalizes the address and the address of the client', () => {
      const { service } = createService();

      expect(service.key(' Ada@Example.com ', ' 203.0.113.7 ')).toBe(
        'login:ada@example.com:203.0.113.7',
      );
    });

    it('groups IPv6 addresses by their subnet', () => {
      const { service } = createService();

      expect(service.key('ada@example.com', '2001:0db8:0:0:0:0:0:1')).toBe(
        'login:ada@example.com:2001:db8::/64',
      );
    });
  });

  describe('recordFailure', () => {
    it('stores the first failure for the window', async () => {
      const { service, cache } = createService();

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 0 });

      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        [NOW],
        900_000,
      );
    });

    it('counts the failures already stored', async () => {
      const { service, cache } = createService({ maxAttempts: 3 });
      cache.get.mockResolvedValue([NOW - 1_000, NOW - 500]);

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 3, blocked: true, retryAfterMs: 899_000 });
    });

    it('drops failures that left the sliding window', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue([NOW - 900_001, NOW - 60_000]);

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 2, blocked: false, retryAfterMs: 0 });
      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        [NOW - 60_000, NOW],
        900_000,
      );
    });

    it('keeps only the last failures so a flood cannot grow the entry', async () => {
      const { service, cache } = createService({ maxAttempts: 2 });
      cache.get.mockResolvedValue([NOW - 3_000, NOW - 2_000]);

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 2, blocked: true, retryAfterMs: 898_000 });
      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        [NOW - 2_000, NOW],
        900_000,
      );
    });
  });

  describe('status', () => {
    it('answers the stored failures without writing', async () => {
      const { service, cache } = createService({ maxAttempts: 2 });
      cache.get.mockResolvedValue([NOW - 1_000, NOW - 500]);

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 2, blocked: true, retryAfterMs: 899_000 });
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('answers unblocked when nothing was stored', async () => {
      const { service } = createService();

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 0, blocked: false, retryAfterMs: 0 });
    });

    it('ignores failures that left the sliding window', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue([NOW - 900_000]);

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 0, blocked: false, retryAfterMs: 0 });
    });
  });

  describe('clear', () => {
    it('forgets the failures of the key', async () => {
      const { service, cache } = createService();

      await service.clear(' ada@example.com ', '203.0.113.7');

      expect(cache.del).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
      );
    });
  });
});
