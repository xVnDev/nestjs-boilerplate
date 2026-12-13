import { Logger } from '@nestjs/common';
import { HttpTimeoutError, type HttpClient } from '@nestjs/http-client';
import type { CacheService } from '../../../common/cache/cache.service.js';
import type { PasswordPolicyConfig } from '../../../config/password-policy.config.js';
import { BreachCheckService } from './breach-check.service.js';

// SHA-1("password"), in the upper-case hex Have I Been Pwned compares.
const PREFIX = '5BAA6';
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';
const RANGE_URL = `https://api.pwnedpasswords.com/range/${PREFIX}`;
const CACHE_KEY = `auth:breach:${PREFIX}`;

// SHA-1("pässwörd-café-12") as UTF-8. A non-ASCII vector, so a change to
// UTF-16, to a different encoding, or to a stronger algorithm fails here
// instead of quietly turning every lookup into a miss.
const UNICODE_PASSWORD = 'pässwörd-café-12';
const UNICODE_PREFIX = 'E7044';
const UNICODE_SUFFIX = 'EC9506B7BA5FAFB2BD072903ED3E88B3355';

const policy = (
  breachCheck: Partial<PasswordPolicyConfig['breachCheck']> = {},
): PasswordPolicyConfig => ({
  minLength: 12,
  maxLength: 128,
  breachCheck: {
    enabled: true,
    failOpen: true,
    cacheTtlMs: 86_400_000,
    timeoutMs: 2_000,
    ...breachCheck,
  },
});

const createService = (
  breachCheck: Partial<PasswordPolicyConfig['breachCheck']> = {},
) => {
  const http = { get: vi.fn() };
  const cache = { get: vi.fn(), set: vi.fn() };
  cache.get.mockResolvedValue(undefined);
  cache.set.mockResolvedValue(true);
  const service = new BreachCheckService(
    http as unknown as HttpClient,
    cache as unknown as CacheService,
    policy(breachCheck),
  );

  return { service, http, cache };
};

const timeout = () =>
  new HttpTimeoutError({
    method: 'GET',
    url: RANGE_URL,
    timeoutMs: 2_000,
  });

describe('BreachCheckService', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('lookup', () => {
    it('sends only the first five hex characters of the SHA-1', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({ data: `${SUFFIX}:42\r\n` });

      await expect(service.check('password')).resolves.toEqual({
        status: 'breached',
        count: 42,
      });
      expect(http.get).toHaveBeenCalledWith(`/${PREFIX}`, {
        responseType: 'text',
        headers: { 'add-padding': 'true' },
        timeout: 2_000,
        retry: false,
      });
    });

    it('hashes UTF-8 bytes, the form the range API recorded', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({ data: `${UNICODE_SUFFIX}:4\r\n` });

      await expect(service.check(UNICODE_PASSWORD)).resolves.toEqual({
        status: 'breached',
        count: 4,
      });
      expect(http.get).toHaveBeenCalledWith(
        `/${UNICODE_PREFIX}`,
        expect.anything(),
      );
    });

    it('matches the suffix whatever case the answer uses', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({
        data: `AAAAA1111111111111111111111111111111:3\r\n${SUFFIX.toLowerCase()}:7`,
      });

      await expect(service.check('password')).resolves.toEqual({
        status: 'breached',
        count: 7,
      });
    });

    it('treats a padded zero count as clean', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({
        data: `AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:0\r\n${SUFFIX}:0`,
      });

      await expect(service.check('password')).resolves.toEqual({
        status: 'allowed',
        via: 'clean',
      });
    });

    it('answers clean when the suffix is not in the range', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({
        data: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:12\r\nBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB:5',
      });

      await expect(service.check('password')).resolves.toEqual({
        status: 'allowed',
        via: 'clean',
      });
    });

    it('ignores lines that are not a suffix and a count', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({
        data: [
          '<html>proxy error</html>',
          'not hex:5',
          'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:5',
          `${SUFFIX}:9`,
          '',
        ].join('\n'),
      });

      await expect(service.check('password')).resolves.toEqual({
        status: 'breached',
        count: 9,
      });
    });

    it('uses the configured timeout', async () => {
      const { service, http } = createService({ timeoutMs: 750 });
      http.get.mockResolvedValue({ data: `${SUFFIX}:1` });

      await service.check('password');

      expect(http.get).toHaveBeenCalledWith(
        `/${PREFIX}`,
        expect.objectContaining({ timeout: 750 }),
      );
    });

    it('skips cache and request when the check is disabled', async () => {
      const { service, http, cache } = createService({ enabled: false });

      await expect(service.check('password')).resolves.toEqual({
        status: 'allowed',
        via: 'clean',
      });
      expect(cache.get).not.toHaveBeenCalled();
      expect(http.get).not.toHaveBeenCalled();
    });
  });

  describe('cache', () => {
    it('answers from the cached range without a request', async () => {
      const { service, http, cache } = createService();
      cache.get.mockResolvedValue(
        `AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:3\r\n${SUFFIX}:7`,
      );

      await expect(service.check('password')).resolves.toEqual({
        status: 'breached',
        count: 7,
      });
      expect(cache.get).toHaveBeenCalledWith(CACHE_KEY);
      expect(http.get).not.toHaveBeenCalled();
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('stores a fetched range under the prefix for the configured lifetime', async () => {
      const { service, http, cache } = createService();
      http.get.mockResolvedValue({ data: `${SUFFIX}:42` });

      await service.check('password');

      expect(cache.set).toHaveBeenCalledWith(
        CACHE_KEY,
        `${SUFFIX}:42`,
        86_400_000,
      );
    });

    it('does not cache an answer without range lines', async () => {
      const { service, http, cache } = createService();
      http.get.mockResolvedValue({ data: '<html>maintenance</html>' });

      await service.check('password');

      expect(cache.set).not.toHaveBeenCalled();
    });

    it('asks Have I Been Pwned when the read fails', async () => {
      const { service, http, cache } = createService();
      cache.get.mockRejectedValue(new Error('redis down'));
      http.get.mockResolvedValue({ data: `${SUFFIX}:5` });

      await expect(service.check('password')).resolves.toEqual({
        status: 'breached',
        count: 5,
      });
      expect(warn).toHaveBeenCalledWith(
        'Password breach cache read failed; asking Have I Been Pwned instead',
        expect.stringContaining('redis down'),
      );
    });

    it('answers the lookup when the write fails', async () => {
      const { service, http, cache } = createService();
      http.get.mockResolvedValue({ data: `${SUFFIX}:5` });
      cache.set.mockRejectedValue('redis down');

      await expect(service.check('password')).resolves.toEqual({
        status: 'breached',
        count: 5,
      });
      expect(warn).toHaveBeenCalledWith(
        'Password breach cache write failed; the next sign-up asks again',
        'redis down',
      );
    });
  });

  describe('failed lookup', () => {
    it('lets the password through by default after a timeout', async () => {
      const { service, http } = createService();
      http.get.mockRejectedValue(timeout());

      await expect(service.check('password')).resolves.toEqual({
        status: 'allowed',
        via: 'fail-open',
      });
      expect(warn).toHaveBeenCalledWith(
        'Password breach check unavailable (timeout); allowing the password',
        expect.any(String),
      );
    });

    it('lets the password through after an HTTP failure', async () => {
      const { service, http } = createService();
      http.get.mockRejectedValue(new Error('500 Internal Server Error'));

      await expect(service.check('password')).resolves.toEqual({
        status: 'allowed',
        via: 'fail-open',
      });
    });

    it('lets the password through after a malformed answer', async () => {
      const { service, http } = createService();
      http.get.mockResolvedValue({ data: '<html>maintenance</html>' });

      await expect(service.check('password')).resolves.toEqual({
        status: 'allowed',
        via: 'fail-open',
      });
    });

    it('refuses an empty answer when the policy fails closed', async () => {
      const { service, http } = createService({ failOpen: false });
      http.get.mockResolvedValue({ data: '' });

      await expect(service.check('password')).resolves.toEqual({
        status: 'unavailable',
        reason: 'malformed',
      });
      expect(warn).toHaveBeenCalledWith(
        'Password breach check unavailable (malformed); refusing the password',
      );
    });

    it('reports a timeout when the policy fails closed', async () => {
      const { service, http } = createService({ failOpen: false });
      http.get.mockRejectedValue(timeout());

      await expect(service.check('password')).resolves.toEqual({
        status: 'unavailable',
        reason: 'timeout',
      });
    });

    it('reports an HTTP failure when the policy fails closed', async () => {
      const { service, http } = createService({ failOpen: false });
      http.get.mockRejectedValue(new Error('500 Internal Server Error'));

      await expect(service.check('password')).resolves.toEqual({
        status: 'unavailable',
        reason: 'http',
      });
    });

    it('refuses a corrupted cached range when the policy fails closed', async () => {
      const { service, cache } = createService({ failOpen: false });
      cache.get.mockResolvedValue('<html>maintenance</html>');

      await expect(service.check('password')).resolves.toEqual({
        status: 'unavailable',
        reason: 'malformed',
      });
    });

    it('logs neither the password nor the digest', async () => {
      const { service, http } = createService();
      const password = 'correct horse battery staple';
      http.get.mockRejectedValue(timeout());

      await service.check(password);

      const logged = JSON.stringify(warn.mock.calls);
      expect(logged).not.toContain(password);
      expect(logged).not.toContain(SUFFIX);
      expect(logged).not.toContain(SUFFIX.toLowerCase());
    });
  });
});
