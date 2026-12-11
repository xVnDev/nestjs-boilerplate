import { UnauthorizedException } from '@nestjs/common';
import type {
  SignInService,
  TokenPair,
  TokenService,
} from '@nestjs/authentication';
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

const pair: TokenPair = {
  accessToken: 'access',
  expiresIn: 900,
  refreshToken: 'refresh',
};

const createController = () => {
  const credentials = { register: vi.fn(), verify: vi.fn() };
  const signInService = {
    signIn: vi.fn(),
    signOut: vi.fn(),
    signOutEverywhere: vi.fn(),
  };
  const tokens = { issue: vi.fn(), refresh: vi.fn(), revoke: vi.fn() };
  const controller = new AuthController(
    credentials as unknown as CredentialsService,
    signInService as unknown as SignInService,
    tokens as unknown as TokenService,
  );

  return { controller, credentials, signInService, tokens };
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

  it('ends the browser session', async () => {
    const { controller, signInService } = createController();

    await expect(controller.signOut()).resolves.toBeUndefined();
    expect(signInService.signOut).toHaveBeenCalledOnce();
  });

  it('ends every session of the signed-in user', async () => {
    const { controller, signInService } = createController();

    await expect(controller.signOutEverywhere(user)).resolves.toBeUndefined();
    expect(signInService.signOutEverywhere).toHaveBeenCalledWith('user');
  });

  it('issues a token pair to a token client', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(user);
    tokens.issue.mockResolvedValue(pair);

    await expect(
      controller.issueTokens({
        email: 'ada@example.com',
        password: 'correct horse',
      }),
    ).resolves.toBe(pair);
    expect(tokens.issue).toHaveBeenCalledWith('user', {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
  });

  it('rejects a token request with a wrong password', async () => {
    const { controller, credentials, tokens } = createController();
    credentials.verify.mockResolvedValue(undefined);

    await expect(
      controller.issueTokens({
        email: 'ada@example.com',
        password: 'wrong password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('rotates a refresh token', async () => {
    const { controller, tokens } = createController();
    tokens.refresh.mockResolvedValue(pair);

    await expect(
      controller.refreshTokens({ refreshToken: 'refresh' }),
    ).resolves.toBe(pair);
    expect(tokens.refresh).toHaveBeenCalledWith('refresh');
  });

  it('revokes a refresh token', async () => {
    const { controller, tokens } = createController();

    await expect(
      controller.revokeTokens({ refreshToken: 'refresh' }),
    ).resolves.toBeUndefined();
    expect(tokens.revoke).toHaveBeenCalledWith('refresh');
  });
});
