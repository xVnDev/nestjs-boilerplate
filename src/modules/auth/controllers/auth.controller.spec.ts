import { UnauthorizedException } from '@nestjs/common';
import type { SignInService } from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { AuthController } from './auth.controller.js';
import type { CredentialsService } from '../services/credentials.service.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: false,
  roles: ['customer'],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const createController = () => {
  const credentials = { register: vi.fn(), verify: vi.fn() };
  const signInService = { signIn: vi.fn() };
  const controller = new AuthController(
    credentials as unknown as CredentialsService,
    signInService as unknown as SignInService,
  );

  return { controller, credentials, signInService };
};

describe('AuthController', () => {
  it('creates an account and signs the browser in', async () => {
    const { controller, credentials, signInService } = createController();
    credentials.register.mockResolvedValue(user);

    await expect(
      controller.signUp({
        email: 'ada@example.com',
        password: 'correct horse',
      }),
    ).resolves.toEqual({ user });
    expect(credentials.register).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct horse',
    });
    expect(signInService.signIn).toHaveBeenCalledWith('user', {
      method: 'password',
    });
  });

  it('signs the browser in with a correct password', async () => {
    const { controller, credentials, signInService } = createController();
    credentials.verify.mockResolvedValue(user);

    await expect(
      controller.signIn({
        email: 'ada@example.com',
        password: 'correct horse',
      }),
    ).resolves.toEqual({ user });
    expect(signInService.signIn).toHaveBeenCalledWith('user', {
      method: 'password',
    });
  });

  it('rejects a wrong address or password without starting a session', async () => {
    const { controller, credentials, signInService } = createController();
    credentials.verify.mockResolvedValue(undefined);

    await expect(
      controller.signIn({
        email: 'ada@example.com',
        password: 'wrong password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signInService.signIn).not.toHaveBeenCalled();
  });
});
