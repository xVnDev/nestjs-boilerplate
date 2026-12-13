import { HttpTimeoutError, type HttpClient } from '@nestjs/http-client';
import type { PasswordPolicyConfig } from '../../../config/password-policy.config.js';
import { BreachCheckService } from './breach-check.service.js';

// SHA-1("password"), in the upper-case hex Have I Been Pwned compares.
const PREFIX = '5BAA6';
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';

const policy = (
  breachCheck: Partial<PasswordPolicyConfig['breachCheck']> = {},
) => ({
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
  const service = new BreachCheckService(
    http as unknown as HttpClient,
    policy(breachCheck),
  );

  return { service, http };
};

describe('BreachCheckService', () => {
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
      status: 'clean',
    });
  });

  it('answers clean when the suffix is not in the range', async () => {
    const { service, http } = createService();
    http.get.mockResolvedValue({
      data: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:12\r\nBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB:5',
    });

    await expect(service.check('password')).resolves.toEqual({
      status: 'clean',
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

  it('reports an answer with no range lines as malformed', async () => {
    const { service, http } = createService();
    http.get.mockResolvedValue({ data: '<html>maintenance</html>' });

    await expect(service.check('password')).resolves.toEqual({
      status: 'unavailable',
      reason: 'malformed',
    });
  });

  it('reports an empty answer as malformed', async () => {
    const { service, http } = createService();
    http.get.mockResolvedValue({ data: '' });

    await expect(service.check('password')).resolves.toEqual({
      status: 'unavailable',
      reason: 'malformed',
    });
  });

  it('reports the timeout the client raised', async () => {
    const { service, http } = createService();
    http.get.mockRejectedValue(
      new HttpTimeoutError({
        method: 'GET',
        url: `https://api.pwnedpasswords.com/range/${PREFIX}`,
        timeoutMs: 2_000,
      }),
    );

    await expect(service.check('password')).resolves.toEqual({
      status: 'unavailable',
      reason: 'timeout',
    });
  });

  it('reports any other request failure as an http failure', async () => {
    const { service, http } = createService();
    http.get.mockRejectedValue(new Error('500 Internal Server Error'));

    await expect(service.check('password')).resolves.toEqual({
      status: 'unavailable',
      reason: 'http',
    });
  });

  it('skips the request when the check is disabled', async () => {
    const { service, http } = createService({ enabled: false });

    await expect(service.check('password')).resolves.toEqual({
      status: 'clean',
    });
    expect(http.get).not.toHaveBeenCalled();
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
});
