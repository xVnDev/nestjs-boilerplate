import {
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { PasswordHasher } from '@nestjs/authentication';
import { QueryFailedError } from 'typeorm';
import type { PasswordPolicyConfig } from '../../../config/password-policy.config.js';
import type { User } from '../../users/users.types.js';
import type { UsersRepository } from '../../users/users.repository.js';
import type { BreachCheckService } from './breach-check.service.js';
import { CredentialsService } from './credentials.service.js';
import { PasswordPolicyService } from './password-policy.service.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: false,
  roles: ['customer'],
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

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

const uniqueViolation = (code = '23505') =>
  new QueryFailedError(
    'INSERT INTO users',
    [],
    Object.assign(new Error(), { code }),
  );

const createService = () => {
  const users = {
    create: vi.fn(),
    findCredentials: vi.fn(),
    findCredentialsById: vi.fn(),
    updatePasswordHash: vi.fn(),
    changePassword: vi.fn(),
    findById: vi.fn(),
  };
  const hasher = {
    hash: vi.fn(),
    verify: vi.fn(),
    needsRehash: vi.fn(),
  };
  const breach = { check: vi.fn() };
  breach.check.mockResolvedValue({ status: 'allowed', via: 'clean' });
  const service = new CredentialsService(
    users as unknown as UsersRepository,
    hasher as unknown as PasswordHasher,
    new PasswordPolicyService(policyConfig),
    breach as unknown as BreachCheckService,
  );

  return { service, users, hasher, breach };
};

const responseOf = (error: unknown) => (error as HttpException).getResponse();

describe('CredentialsService', () => {
  describe('register', () => {
    it('hashes the password and creates the account', async () => {
      const { service, users, hasher } = createService();
      hasher.hash.mockResolvedValue('scrypt$hash');
      users.create.mockResolvedValue(user);

      await expect(
        service.register({
          email: 'ada@example.com',
          password: 'correct horse',
        }),
      ).resolves.toBe(user);
      expect(hasher.hash).toHaveBeenCalledWith('correct horse');
      expect(users.create).toHaveBeenCalledWith({
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
    });

    it('passes the locale of the request to the new account', async () => {
      const { service, users, hasher } = createService();
      hasher.hash.mockResolvedValue('scrypt$hash');
      users.create.mockResolvedValue(user);

      await service.register({
        email: 'ada@example.com',
        password: 'correct horse',
        locale: 'vi',
      });

      expect(users.create).toHaveBeenCalledWith({
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
        locale: 'vi',
      });
    });

    it('answers 409 when the address already exists', async () => {
      const { service, users, hasher } = createService();
      hasher.hash.mockResolvedValue('scrypt$hash');
      users.create.mockRejectedValue(uniqueViolation());

      await expect(
        service.register({
          email: 'ada@example.com',
          password: 'correct horse',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('lets a unique violation of another constraint through', async () => {
      const { service, users, hasher } = createService();
      const error = uniqueViolation('23503');
      hasher.hash.mockResolvedValue('scrypt$hash');
      users.create.mockRejectedValue(error);

      await expect(
        service.register({
          email: 'ada@example.com',
          password: 'correct horse',
        }),
      ).rejects.toBe(error);
    });

    it('lets errors that are not database errors through', async () => {
      const { service, users, hasher } = createService();
      const error = new Error('connection lost');
      hasher.hash.mockResolvedValue('scrypt$hash');
      users.create.mockRejectedValue(error);

      await expect(
        service.register({
          email: 'ada@example.com',
          password: 'correct horse',
        }),
      ).rejects.toBe(error);
    });

    it('hashes the NFKC form the policy returned', async () => {
      const { service, users, hasher, breach } = createService();
      hasher.hash.mockResolvedValue('scrypt$hash');
      users.create.mockResolvedValue(user);

      await service.register({
        email: 'ada@example.com',
        password: 'Ａ'.repeat(12),
      });

      expect(breach.check).toHaveBeenCalledWith('A'.repeat(12));
      expect(hasher.hash).toHaveBeenCalledWith('A'.repeat(12));
    });

    it('refuses a password under the minimum without hashing it', async () => {
      const { service, users, hasher, breach } = createService();

      const error = await service
        .register({ email: 'ada@example.com', password: 'short' })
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
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    });

    it('refuses a breached password with a stable error code', async () => {
      const { service, users, hasher, breach } = createService();
      breach.check.mockResolvedValue({ status: 'breached', count: 42 });

      const error = await service
        .register({
          email: 'ada@example.com',
          password: 'correct horse battery',
        })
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
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    });

    it('answers 503 when a fail-closed breach check could not run', async () => {
      const { service, users, hasher, breach } = createService();
      breach.check.mockResolvedValue({
        status: 'unavailable',
        reason: 'timeout',
      });

      const error = await service
        .register({
          email: 'ada@example.com',
          password: 'correct horse battery',
        })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(responseOf(error)).toEqual({
        statusCode: 503,
        errorCode: 'password_check_unavailable',
        message: 'The password could not be checked, try again later',
        errors: [{ field: 'password', code: 'auth.password.checkUnavailable' }],
      });
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.create).not.toHaveBeenCalled();
    });
  });

  describe('verify', () => {
    it('checks the dummy hash for an unknown address and rejects', async () => {
      const { service, users, hasher } = createService();
      hasher.verify.mockResolvedValue(false);

      await expect(
        service.verify('missing@example.com', 'wrong password'),
      ).resolves.toBeUndefined();
      expect(hasher.verify).toHaveBeenCalledWith('wrong password', undefined);
      expect(users.findById).not.toHaveBeenCalled();
    });

    it('checks the NFKC form against the stored hash', async () => {
      const { service, users, hasher } = createService();
      users.findCredentials.mockResolvedValue({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
      users.findById.mockResolvedValue(user);
      hasher.verify.mockResolvedValue(true);
      hasher.needsRehash.mockReturnValue(false);

      await expect(
        service.verify('ada@example.com', 'e\u0301'.repeat(12)),
      ).resolves.toBe(user);
      expect(hasher.verify).toHaveBeenCalledWith('é'.repeat(12), 'scrypt$hash');
    });

    it('rejects a wrong password without reading the user again', async () => {
      const { service, users, hasher } = createService();
      users.findCredentials.mockResolvedValue({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
      hasher.verify.mockResolvedValue(false);

      await expect(
        service.verify('ada@example.com', 'wrong password'),
      ).resolves.toBeUndefined();
      expect(users.findById).not.toHaveBeenCalled();
    });

    it('returns the user for a correct password', async () => {
      const { service, users, hasher } = createService();
      users.findCredentials.mockResolvedValue({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
      users.findById.mockResolvedValue(user);
      hasher.verify.mockResolvedValue(true);
      hasher.needsRehash.mockReturnValue(false);

      await expect(
        service.verify('ada@example.com', 'correct horse'),
      ).resolves.toBe(user);
      expect(hasher.needsRehash).toHaveBeenCalledWith('scrypt$hash');
      expect(users.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('reports a user deleted between the two reads', async () => {
      const { service, users, hasher } = createService();
      users.findCredentials.mockResolvedValue({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
      hasher.verify.mockResolvedValue(true);
      hasher.needsRehash.mockReturnValue(false);

      await expect(
        service.verify('ada@example.com', 'correct horse'),
      ).resolves.toBeUndefined();
    });

    it('upgrades a hash stored with weaker parameters', async () => {
      const { service, users, hasher } = createService();
      users.findCredentials.mockResolvedValue({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$old',
      });
      users.findById.mockResolvedValue(user);
      hasher.verify.mockResolvedValue(true);
      hasher.needsRehash.mockReturnValue(true);
      hasher.hash.mockResolvedValue('scrypt$new');

      await expect(
        service.verify('ada@example.com', 'correct horse'),
      ).resolves.toBe(user);
      expect(users.updatePasswordHash).toHaveBeenCalledWith(
        'user',
        'scrypt$new',
      );
    });

    it('handles an account without a password', async () => {
      const { service, users, hasher } = createService();
      users.findCredentials.mockResolvedValue({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: null,
      });
      users.findById.mockResolvedValue(user);
      hasher.verify.mockResolvedValue(true);
      hasher.needsRehash.mockReturnValue(false);

      await expect(
        service.verify('ada@example.com', 'correct horse'),
      ).resolves.toBe(user);
      expect(hasher.needsRehash).toHaveBeenCalledWith('');
    });
  });

  describe('verifyCurrentPassword', () => {
    const credentials = {
      id: 'user',
      email: 'ada@example.com',
      passwordHash: 'scrypt$old',
    };

    it('accepts the password the account signs in with', async () => {
      const { service, users, hasher } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);

      await expect(
        service.verifyCurrentPassword('user', 'correct horse'),
      ).resolves.toBe(true);

      expect(users.findCredentialsById).toHaveBeenCalledWith('user');
      expect(hasher.verify).toHaveBeenCalledWith('correct horse', 'scrypt$old');
    });

    it('rejects a password that does not match the stored hash', async () => {
      const { service, users, hasher } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(false);

      await expect(
        service.verifyCurrentPassword('user', 'wrong password'),
      ).resolves.toBe(false);
    });

    it('rejects an account without a password', async () => {
      const { service, hasher } = createService();
      hasher.verify.mockResolvedValue(false);

      await expect(
        service.verifyCurrentPassword('missing', 'correct horse'),
      ).resolves.toBe(false);

      expect(hasher.verify).toHaveBeenCalledWith('correct horse', undefined);
    });

    it('checks the password in its NFKC form', async () => {
      const { service, users, hasher } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);

      await service.verifyCurrentPassword('user', 'e\u0301'.repeat(12));

      expect(hasher.verify).toHaveBeenCalledWith('é'.repeat(12), 'scrypt$old');
    });
  });

  describe('changePassword', () => {
    const credentials = {
      id: 'user',
      email: 'ada@example.com',
      passwordHash: 'scrypt$old',
    };

    it('stores the hash of the new password', async () => {
      const { service, users, hasher, breach } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);
      hasher.hash.mockResolvedValue('scrypt$new');

      await expect(
        service.changePassword(
          'user',
          'correct horse',
          'correct horse battery staple',
        ),
      ).resolves.toBeUndefined();

      expect(users.findCredentialsById).toHaveBeenCalledWith('user');
      expect(hasher.verify).toHaveBeenCalledWith('correct horse', 'scrypt$old');
      expect(breach.check).toHaveBeenCalledWith('correct horse battery staple');
      expect(users.changePassword).toHaveBeenCalledWith('user', 'scrypt$new');
    });

    it('answers 401 for a wrong current password', async () => {
      const { service, users, hasher, breach } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(false);

      await expect(
        service.changePassword(
          'user',
          'wrong password',
          'correct horse battery staple',
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(breach.check).not.toHaveBeenCalled();
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.changePassword).not.toHaveBeenCalled();
    });

    it('answers 401 for an account without credentials', async () => {
      const { service, users, hasher } = createService();
      hasher.verify.mockResolvedValue(false);

      await expect(
        service.changePassword(
          'missing',
          'correct horse',
          'correct horse battery staple',
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(hasher.verify).toHaveBeenCalledWith('correct horse', undefined);
      expect(users.changePassword).not.toHaveBeenCalled();
    });

    it('checks the current password in its NFKC form', async () => {
      const { service, users, hasher } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);
      hasher.hash.mockResolvedValue('scrypt$new');

      await service.changePassword(
        'user',
        'e\u0301'.repeat(12),
        'correct horse battery staple',
      );

      expect(hasher.verify).toHaveBeenCalledWith('é'.repeat(12), 'scrypt$old');
    });

    it('hashes the NFKC form of the new password', async () => {
      const { service, users, hasher } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);
      hasher.hash.mockResolvedValue('scrypt$new');

      await service.changePassword('user', 'correct horse', 'Ａ'.repeat(12));

      expect(users.changePassword).toHaveBeenCalledWith('user', 'scrypt$new');
      expect(hasher.hash).toHaveBeenCalledWith('A'.repeat(12));
    });

    it('refuses a short new password without touching the stored hash', async () => {
      const { service, users, hasher, breach } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);

      const error = await service
        .changePassword('user', 'correct horse', 'short')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(responseOf(error)).toMatchObject({
        statusCode: 400,
        errorCode: 'password_policy_violation',
        errors: [{ field: 'password', code: 'auth.password.tooShort' }],
      });
      expect(breach.check).not.toHaveBeenCalled();
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.changePassword).not.toHaveBeenCalled();
    });

    it('refuses a breached new password without touching the stored hash', async () => {
      const { service, users, hasher, breach } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);
      breach.check.mockResolvedValue({ status: 'breached', count: 42 });

      const error = await service
        .changePassword('user', 'correct horse', 'correct horse battery staple')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(responseOf(error)).toMatchObject({
        statusCode: 400,
        errorCode: 'password_breached',
      });
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.changePassword).not.toHaveBeenCalled();
    });

    it('answers 503 when a fail-closed check could not run', async () => {
      const { service, users, hasher, breach } = createService();
      users.findCredentialsById.mockResolvedValue(credentials);
      hasher.verify.mockResolvedValue(true);
      breach.check.mockResolvedValue({
        status: 'unavailable',
        reason: 'timeout',
      });

      const error = await service
        .changePassword('user', 'correct horse', 'correct horse battery staple')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect(hasher.hash).not.toHaveBeenCalled();
      expect(users.changePassword).not.toHaveBeenCalled();
    });
  });
});
