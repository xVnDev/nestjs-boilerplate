import type {
  EmailVerificationService,
  PasswordResetResult,
  PasswordResetService,
} from '@nestjs/authentication';
import type { CacheService } from '../../../common/cache/cache.service.js';
import { AccountMailService } from './account-mail.service.js';

const user = { id: 'user', email: 'ada@example.com' };

const createService = () => {
  const verification = { send: vi.fn() };
  const passwordReset = { request: vi.fn(), reset: vi.fn() };
  const cache = { get: vi.fn(), set: vi.fn() };
  const service = new AccountMailService(
    verification as unknown as EmailVerificationService,
    passwordReset as unknown as PasswordResetService,
    cache as unknown as CacheService,
  );
  const logger = (
    service as unknown as { logger: { error: (...args: unknown[]) => void } }
  ).logger;
  const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

  return { service, verification, passwordReset, cache, error };
};

describe('AccountMailService', () => {
  describe('sendVerification', () => {
    it('mails the link and starts the cooldown', async () => {
      const { service, verification, cache } = createService();
      cache.get.mockResolvedValue(undefined);
      verification.send.mockResolvedValue({
        expiresAt: new Date('2026-01-02T00:00:00.000Z'),
      });

      await expect(service.sendVerification(user)).resolves.toEqual({
        sent: true,
      });
      expect(verification.send).toHaveBeenCalledWith(user);
      expect(cache.set).toHaveBeenCalledWith(
        'auth:email-verification:user',
        true,
        60_000,
      );
    });

    it('sends nothing while the cooldown is running', async () => {
      const { service, verification, cache } = createService();
      cache.get.mockResolvedValue(true);

      await expect(service.sendVerification(user)).resolves.toEqual({
        sent: false,
      });
      expect(verification.send).not.toHaveBeenCalled();
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('reports a failed send without starting the cooldown', async () => {
      const { service, verification, cache, error } = createService();
      cache.get.mockResolvedValue(undefined);
      verification.send.mockRejectedValue(new Error('smtp down'));

      await expect(service.sendVerification(user)).resolves.toEqual({
        sent: false,
      });
      expect(error).toHaveBeenCalledWith(
        'Could not send a verification mail to user user',
        expect.any(String),
      );
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('logs a failure that is not an error', async () => {
      const { service, verification, cache, error } = createService();
      cache.get.mockResolvedValue(undefined);
      verification.send.mockRejectedValue('smtp down');

      await expect(service.sendVerification(user)).resolves.toEqual({
        sent: false,
      });
      expect(error).toHaveBeenCalledWith(
        'Could not send a verification mail to user user',
        'smtp down',
      );
    });
  });

  describe('requestPasswordReset', () => {
    it('starts a reset for the address', () => {
      const { service, passwordReset } = createService();

      service.requestPasswordReset('ada@example.com');

      expect(passwordReset.request).toHaveBeenCalledWith('ada@example.com');
    });
  });

  describe('resetPassword', () => {
    it('sets the new password from the link', async () => {
      const { service, passwordReset } = createService();
      const result: PasswordResetResult = { userId: 'user' };
      passwordReset.reset.mockResolvedValue(result);

      await expect(
        service.resetPassword('reset', 'new password'),
      ).resolves.toBe(result);
      expect(passwordReset.reset).toHaveBeenCalledWith('reset', 'new password');
    });

    it('reports an unknown or expired link', async () => {
      const { service, passwordReset } = createService();
      passwordReset.reset.mockResolvedValue(null);

      await expect(
        service.resetPassword('used', 'new password'),
      ).resolves.toBeNull();
    });
  });
});
