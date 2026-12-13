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
  stuffingMaxAccounts: 10,
  stuffingWindowMs: 3_600_000,
  ...overrides,
});

interface Stored {
  account?: {
    failures: number[];
    lockedUntil: number | null;
  };
  stuffing?: { account: string; at: number }[];
}

const createService = (
  overrides: Partial<LoginAttemptsConfig> = {},
  stored: Stored = {},
) => {
  const cache = { get: vi.fn(), set: vi.fn(), del: vi.fn() };
  cache.get.mockImplementation((key: string) =>
    Promise.resolve(
      key.startsWith('stuffing:') ? stored.stuffing : stored.account,
    ),
  );
  cache.set.mockResolvedValue(true);
  cache.del.mockResolvedValue(true);
  const service = new LoginAttemptsService(
    cache as unknown as CacheService,
    config(overrides),
  );

  return { service, cache };
};

const NOW = new Date('2026-12-13T12:00:00.000Z').getTime();
const IP = '203.0.113.7';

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

    it('keys the stuffing detector by address only', () => {
      const { service } = createService();

      expect(service.stuffingKey(' 2001:0db8:0:0:0:0:0:1 ')).toBe(
        'stuffing:2001:db8::/64',
      );
    });
  });

  describe('recordFailure', () => {
    it('stores the first failure and asks for the base backoff', async () => {
      const { service, cache } = createService();

      await expect(
        service.recordFailure('ada@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });

      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        { failures: [NOW], lockedUntil: null },
        900_000,
      );
    });

    it('doubles the wait with every failure under the limit', async () => {
      const { service } = createService(
        {},
        { account: { failures: [NOW - 1_000], lockedUntil: null } },
      );

      await expect(
        service.recordFailure('ada@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 2, blocked: false, retryAfterMs: 1_000 });
    });

    it('drops failures that left the sliding window', async () => {
      const { service, cache } = createService(
        {},
        {
          account: {
            failures: [NOW - 900_001, NOW - 60_000],
            lockedUntil: null,
          },
        },
      );

      await expect(
        service.recordFailure('ada@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 2, blocked: false, retryAfterMs: 1_000 });
      expect(cache.set).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
        { failures: [NOW - 60_000, NOW], lockedUntil: null },
        900_000,
      );
    });

    it('locks the key when the limit is reached and starts the budget over', async () => {
      const { service, cache } = createService(
        { maxAttempts: 2 },
        { account: { failures: [NOW - 2_000], lockedUntil: null } },
      );

      await expect(
        service.recordFailure('ada@example.com', IP, NOW),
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
      const { service, cache } = createService(
        {},
        { account: { failures: [], lockedUntil: NOW + 600_000 } },
      );

      await expect(
        service.recordFailure('ada@example.com', IP, NOW),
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
        service.recordFailure('ada@example.com', IP, NOW),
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
        service.recordFailure('ada@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });
      expect(warn).toHaveBeenCalledWith(
        'Sign-in attempt counter could not be read; letting the attempt through',
        expect.any(String),
      );
    });
  });

  describe('credential stuffing', () => {
    it('adds a new account to the detector of the address', async () => {
      const { service, cache } = createService(
        { stuffingMaxAccounts: 3 },
        { stuffing: [{ account: 'a@example.com', at: NOW - 1_000 }] },
      );

      await expect(
        service.recordFailure('b@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });
      expect(cache.set).toHaveBeenCalledWith(
        'stuffing:203.0.113.7',
        [
          { account: 'a@example.com', at: NOW - 1_000 },
          { account: 'b@example.com', at: NOW },
        ],
        3_600_000,
      );
    });

    it('counts an account once, refreshing the time it failed', async () => {
      const { service, cache } = createService(
        { stuffingMaxAccounts: 2 },
        { stuffing: [{ account: 'ada@example.com', at: NOW - 1_000 }] },
      );

      await expect(
        service.recordFailure(' Ada@Example.com ', IP, NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });
      expect(cache.set).toHaveBeenCalledWith(
        'stuffing:203.0.113.7',
        [{ account: 'ada@example.com', at: NOW }],
        3_600_000,
      );
    });

    it('blocks the address at the distinct account threshold', async () => {
      const { service } = createService(
        { stuffingMaxAccounts: 2 },
        { stuffing: [{ account: 'a@example.com', at: NOW - 1_000 }] },
      );

      await expect(
        service.recordFailure('b@example.com', IP, NOW),
      ).resolves.toEqual({
        failures: 2,
        blocked: true,
        retryAfterMs: 3_599_000,
      });
    });

    it('does not extend a blocked address', async () => {
      const { service, cache } = createService(
        { stuffingMaxAccounts: 2 },
        {
          stuffing: [
            { account: 'a@example.com', at: NOW - 1_000 },
            { account: 'b@example.com', at: NOW - 500 },
          ],
        },
      );

      await expect(
        service.recordFailure('c@example.com', IP, NOW),
      ).resolves.toEqual({
        failures: 2,
        blocked: true,
        retryAfterMs: 3_599_000,
      });
      expect(cache.set).not.toHaveBeenCalledWith(
        'stuffing:203.0.113.7',
        expect.anything(),
        expect.anything(),
      );
      expect(warn).not.toHaveBeenCalled();
    });

    it('drops accounts that left the longer window', async () => {
      const { service, cache } = createService(
        { stuffingMaxAccounts: 3 },
        {
          stuffing: [
            { account: 'old@example.com', at: NOW - 3_600_001 },
            { account: 'b@example.com', at: NOW - 60_000 },
          ],
        },
      );

      await expect(
        service.recordFailure('c@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });
      expect(cache.set).toHaveBeenCalledWith(
        'stuffing:203.0.113.7',
        [
          { account: 'b@example.com', at: NOW - 60_000 },
          { account: 'c@example.com', at: NOW },
        ],
        3_600_000,
      );
    });

    it('logs once when an address starts being blocked, without identifying it', async () => {
      const { service } = createService(
        { stuffingMaxAccounts: 2 },
        { stuffing: [{ account: 'a@example.com', at: NOW - 1_000 }] },
      );

      await service.recordFailure('b@example.com', IP, NOW);

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Credential stuffing suspected'),
      );
      expect(JSON.stringify(warn.mock.calls)).not.toContain('203.0.113.7');
      expect(JSON.stringify(warn.mock.calls)).not.toContain('a@example.com');
    });

    it('lets the request through when the detector cannot be written', async () => {
      const { service, cache } = createService({ stuffingMaxAccounts: 2 });
      cache.set.mockImplementation((key: string) =>
        key.startsWith('stuffing:')
          ? Promise.reject(new Error('redis down'))
          : Promise.resolve(true),
      );

      await expect(
        service.recordFailure('ada@example.com', IP, NOW),
      ).resolves.toEqual({ failures: 1, blocked: false, retryAfterMs: 500 });
      expect(warn).toHaveBeenCalledWith(
        'Credential stuffing counter could not be written; letting the attempt through',
        expect.stringContaining('redis down'),
      );
    });

    it('starts from scratch when the detector cannot be read', async () => {
      const { service, cache } = createService();
      cache.get.mockRejectedValue(new Error('redis down'));

      await service.recordFailure('ada@example.com', IP, NOW);

      expect(warn).toHaveBeenCalledWith(
        'Credential stuffing counter could not be read; letting the attempt through',
        expect.any(String),
      );
    });
  });

  describe('status', () => {
    it('answers the stored failures with the growing pause', async () => {
      const { service, cache } = createService(
        {},
        {
          account: {
            failures: [NOW - 1_000, NOW - 500, NOW - 100],
            lockedUntil: null,
          },
        },
      );

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 3,
          blocked: false,
          retryAfterMs: 2_000,
        },
      );
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('reports the rest of a lockout', async () => {
      const { service } = createService(
        {},
        { account: { failures: [], lockedUntil: NOW + 600_000 } },
      );

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 5,
          blocked: true,
          retryAfterMs: 600_000,
        },
      );
    });

    it('is free again when the lockout ends', async () => {
      const { service } = createService(
        {},
        { account: { failures: [], lockedUntil: NOW } },
      );

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 0,
          blocked: false,
          retryAfterMs: 0,
        },
      );
    });

    it('blocks a full count that lost its lockout', async () => {
      const { service } = createService(
        { maxAttempts: 2 },
        { account: { failures: [NOW - 1_000, NOW - 500], lockedUntil: null } },
      );

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 2,
          blocked: true,
          retryAfterMs: 899_000,
        },
      );
    });

    it('caps the pause at the window', async () => {
      const { service } = createService(
        { windowMs: 1_000, backoffBaseMs: 500 },
        {
          account: {
            failures: [NOW - 400, NOW - 300, NOW - 200],
            lockedUntil: null,
          },
        },
      );

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 3,
          blocked: false,
          retryAfterMs: 1_000,
        },
      );
    });

    it('answers unblocked when nothing was stored', async () => {
      const { service } = createService();

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 0,
          blocked: false,
          retryAfterMs: 0,
        },
      );
    });

    it('ignores failures that left the sliding window', async () => {
      const { service } = createService(
        {},
        { account: { failures: [NOW - 900_000], lockedUntil: null } },
      );

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 0,
          blocked: false,
          retryAfterMs: 0,
        },
      );
    });

    it('lets the request through when the counter cannot be read', async () => {
      const { service, cache } = createService();
      cache.get.mockRejectedValue(new Error('redis down'));

      await expect(service.status('ada@example.com', IP, NOW)).resolves.toEqual(
        {
          failures: 0,
          blocked: false,
          retryAfterMs: 0,
        },
      );
    });
  });

  describe('stuffingStatus', () => {
    it('answers unblocked when nothing was stored', async () => {
      const { service } = createService();

      await expect(service.stuffingStatus(IP, NOW)).resolves.toEqual({
        accounts: 0,
        blocked: false,
        retryAfterMs: 0,
      });
    });

    it('reports a blocked address and the rest of its window', async () => {
      const { service, cache } = createService(
        { stuffingMaxAccounts: 2 },
        {
          stuffing: [
            { account: 'a@example.com', at: NOW - 1_000 },
            { account: 'b@example.com', at: NOW - 500 },
          ],
        },
      );

      await expect(service.stuffingStatus(IP, NOW)).resolves.toEqual({
        accounts: 2,
        blocked: true,
        retryAfterMs: 3_599_000,
      });
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('ignores accounts that left the longer window', async () => {
      const { service } = createService(
        { stuffingMaxAccounts: 2 },
        {
          stuffing: [
            { account: 'old@example.com', at: NOW - 3_600_000 },
            { account: 'b@example.com', at: NOW - 500 },
          ],
        },
      );

      await expect(service.stuffingStatus(IP, NOW)).resolves.toEqual({
        accounts: 1,
        blocked: false,
        retryAfterMs: 0,
      });
    });

    it('lets the request through when the detector cannot be read', async () => {
      const { service, cache } = createService();
      cache.get.mockRejectedValue(new Error('redis down'));

      await expect(service.stuffingStatus(IP, NOW)).resolves.toEqual({
        accounts: 0,
        blocked: false,
        retryAfterMs: 0,
      });
    });
  });

  describe('clear', () => {
    it('forgets the failures of the key', async () => {
      const { service, cache } = createService();

      await service.clear(' ada@example.com ', IP);

      expect(cache.del).toHaveBeenCalledWith(
        'login:ada@example.com:203.0.113.7',
      );
    });

    it('drops the account from the stuffing detector', async () => {
      const { service, cache } = createService(
        {},
        {
          stuffing: [
            { account: 'ada@example.com', at: NOW - 1_000 },
            { account: 'b@example.com', at: NOW - 500 },
          ],
        },
      );

      await service.clear('ada@example.com', IP);

      expect(cache.set).toHaveBeenCalledWith(
        'stuffing:203.0.113.7',
        [{ account: 'b@example.com', at: NOW - 500 }],
        3_600_000,
      );
    });

    it('leaves the detector untouched for an account it does not hold', async () => {
      const { service, cache } = createService();

      await service.clear('ada@example.com', IP);

      expect(cache.set).not.toHaveBeenCalled();
    });

    it('does not fail a sign-in when the cache cannot be cleared', async () => {
      const { service, cache } = createService();
      cache.del.mockRejectedValue(new Error('redis down'));
      cache.get.mockRejectedValue(new Error('redis down'));

      await expect(
        service.clear('ada@example.com', IP),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith(
        'Sign-in attempt counter could not be cleared; letting the attempt through',
        expect.stringContaining('redis down'),
      );
      expect(warn).toHaveBeenCalledWith(
        'Credential stuffing counter could not be cleared; letting the attempt through',
        expect.stringContaining('redis down'),
      );
    });
  });

  it('logs no address and no key', async () => {
    const { service, cache } = createService();
    cache.get.mockRejectedValue(new Error('redis down'));

    await service.status('ada@example.com', IP, NOW);

    expect(JSON.stringify(warn.mock.calls)).not.toContain('ada@example.com');
    expect(JSON.stringify(warn.mock.calls)).not.toContain(IP);
  });
});
