import type {
  EmailVerificationService,
  PasswordResetResult,
  PasswordResetService,
} from '@nestjs/authentication';
import {
  BadRequestException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { CacheService } from '../../../common/cache/cache.service.js';
import type { PasswordPolicyConfig } from '../../../config/password-policy.config.js';
import { AccountMailService } from './account-mail.service.js';
import type { BreachCheckService } from './breach-check.service.js';
import { PasswordPolicyService } from './password-policy.service.js';

const user = { id: 'user', email: 'ada@example.com' };

const policyConfig: PasswordPolicyConfig = {
  minLength: 12,
  maxLength: 128,
  breachCheck: {
    enabled: true,
    failOpen: true,
    cacheTtlMs: 86_400_000,
    timeoutMs: 2_000,
  },
};

const createService = () => {
  const verification = { send: vi.fn() };
  const passwordReset = { request: vi.fn(), reset: vi.fn() };
  const cache = { get: vi.fn(), set: vi.fn() };
  const breach = { check: vi.fn() };
  breach.check.mockResolvedValue({ status: 'allowed', via: 'clean' });
  const service = new AccountMailService(
    verification as unknown as EmailVerificationService,
    passwordReset as unknown as PasswordResetService,
    cache as unknown as CacheService,
    new PasswordPolicyService(policyConfig),
    breach as unknown as BreachCheckService,
  );
  const logger = (
    service as unknown as { logger: { error: (...args: unknown[]) => void } }
  ).logger;
  const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

  return { service, verification, passwordReset, cache, breach, error };
};

const responseOf = (error: unknown) => (error as HttpException).getResponse();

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

    it('refuses a weak password before spending the token', async () => {
      const { service, passwordReset, breach } = createService();

      const error = await service
        .resetPassword('reset', 'short')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(responseOf(error)).toEqual({
        statusCode: 400,
        errorCode: 'password_policy_violation',
        message: 'The password does not meet the policy',
        errors: [
          {
            field: 'password',
            code: 'auth.password.tooShort',
            params: { minimum: 12, maximum: 128, length: 5 },
          },
        ],
      });
      expect(breach.check).not.toHaveBeenCalled();
      expect(passwordReset.reset).not.toHaveBeenCalled();
    });

    it('refuses a breached password before spending the token', async () => {
      const { service, passwordReset, breach } = createService();
      breach.check.mockResolvedValue({ status: 'breached', count: 42 });

      const error = await service
        .resetPassword('reset', 'correct horse battery')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(responseOf(error)).toEqual({
        statusCode: 400,
        errorCode: 'password_breached',
        message: 'This password appears in a public breach',
        errors: [
          {
            field: 'password',
            code: 'auth.password.breached',
            params: { count: 42 },
          },
        ],
      });
      expect(passwordReset.reset).not.toHaveBeenCalled();
    });

    it('answers 503 when a fail-closed check could not run', async () => {
      const { service, passwordReset, breach } = createService();
      breach.check.mockResolvedValue({
        status: 'unavailable',
        reason: 'timeout',
      });

      const error = await service
        .resetPassword('reset', 'correct horse battery')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(responseOf(error)).toMatchObject({
        statusCode: 503,
        errorCode: 'password_check_unavailable',
      });
      expect(passwordReset.reset).not.toHaveBeenCalled();
    });

    it('hashes the NFKC form of the new password', async () => {
      const { service, passwordReset } = createService();
      passwordReset.reset.mockResolvedValue({ userId: 'user' });

      await service.resetPassword('reset', 'Ａ'.repeat(12));

      expect(passwordReset.reset).toHaveBeenCalledWith('reset', 'A'.repeat(12));
    });
  });
});
