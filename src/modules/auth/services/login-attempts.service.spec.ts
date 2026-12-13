import { Logger } from '@nestjs/common';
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
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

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
    it('stores the first failure and asks for the base backoff', async () => {
      const { service, cache } = createService();

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });

      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        { failures: [NOW], lockedUntil: null },
        900_000,
      );
    });

    it('doubles the wait with every failure under the limit', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [NOW - 1_000],
        lockedUntil: null,
      });

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 2, blocked: false, retryAfterMs: 1_000 });
    });

    it('drops failures that left the sliding window', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [NOW - 900_001, NOW - 60_000],
        lockedUntil: null,
      });

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 2, blocked: false, retryAfterMs: 1_000 });
      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        { failures: [NOW - 60_000, NOW], lockedUntil: null },
        900_000,
      );
    });

    it('locks the key when the limit is reached and starts the budget over', async () => {
      const { service, cache } = createService({ maxAttempts: 2 });
      cache.get.mockResolvedValue({
        failures: [NOW - 2_000],
        lockedUntil: null,
      });

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({
        failures: 2,
        blocked: true,
        retryAfterMs: 900_000,
      });
      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        { failures: [], lockedUntil: NOW + 900_000 },
        900_000,
      );
    });

    it('does not extend a lockout with attempts made during it', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [],
        lockedUntil: NOW + 600_000,
      });

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({
        failures: 5,
        blocked: true,
        retryAfterMs: 600_000,
      });
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('lets the request through when the counter cannot be written', async () => {
      const { service, cache } = createService();
      cache.set.mockRejectedValue(new Error('redis down'));

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 0, blocked: false, retryAfterMs: 0 });
      expect(warn).toHaveBeenCalledWith(
        'Sign-in attempt counter could not be written; letting the attempt through',
        expect.stringContaining('redis down'),
      );
    });

    it('counts from scratch when the counter cannot be read', async () => {
      const { service, cache } = createService();
      cache.get.mockRejectedValue(new Error('redis down'));

      await expect(
        service.recordFailure('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });
      expect(warn).toHaveBeenCalledWith(
        'Sign-in attempt counter could not be read; letting the attempt through',
        expect.any(String),
      );
    });
  });

  describe('status', () => {
    it('answers the stored failures with the growing pause', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [NOW - 1_000, NOW - 500, NOW - 100],
        lockedUntil: null,
      });

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 3, blocked: false, retryAfterMs: 2_000 });
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('reports the rest of a lockout', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [],
        lockedUntil: NOW + 600_000,
      });

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({
        failures: 5,
        blocked: true,
        retryAfterMs: 600_000,
      });
    });

    it('is free again when the lockout ends', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [],
        lockedUntil: NOW,
      });

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 0, blocked: false, retryAfterMs: 0 });
    });

    it('blocks a full count that lost its lockout', async () => {
      const { service, cache } = createService({ maxAttempts: 2 });
      cache.get.mockResolvedValue({
        failures: [NOW - 1_000, NOW - 500],
        lockedUntil: null,
      });

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({
        failures: 2,
        blocked: true,
        retryAfterMs: 899_000,
      });
    });

    it('caps the pause at the window', async () => {
      const { service, cache } = createService({
        windowMs: 1_000,
        backoffBaseMs: 500,
      });
      cache.get.mockResolvedValue({
        failures: [NOW - 400, NOW - 300, NOW - 200],
        lockedUntil: null,
      });

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 3, blocked: false, retryAfterMs: 1_000 });
    });

    it('answers unblocked when nothing was stored', async () => {
      const { service } = createService();

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 0, blocked: false, retryAfterMs: 0 });
    });

    it('ignores failures that left the sliding window', async () => {
      const { service, cache } = createService();
      cache.get.mockResolvedValue({
        failures: [NOW - 900_000],
        lockedUntil: null,
      });

      await expect(
        service.status('ada@example.com', '203.0.113.7', NOW),
      ).resolves.toEqual({ failures: 0, blocked: false, retryAfterMs: 0 });
    });

    it('lets the request through when the counter cannot be read', async () => {
      const { service, cache } = createService();
      cache.get.mockRejectedValue(new Error('redis down'));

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

    it('does not fail a sign-in when the cache cannot be cleared', async () => {
      const { service, cache } = createService();
      cache.del.mockRejectedValue(new Error('redis down'));

      await expect(
        service.clear('ada@example.com', '203.0.113.7'),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        'Sign-in attempt counter could not be cleared; letting the attempt through',
        expect.stringContaining('redis down'),
      );
    });
  });

  it('logs no address and no key', async () => {
    const { service, cache } = createService();
    cache.get.mockRejectedValue(new Error('redis down'));

    await service.status('ada@example.com', '203.0.113.7', NOW);

    expect(JSON.stringify(warn.mock.calls)).not.toContain('ada@example.com');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('203.0.113.7');
  });
});
