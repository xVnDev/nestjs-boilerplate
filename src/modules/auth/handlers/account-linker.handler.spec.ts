import { ConflictException, ForbiddenException } from '@nestjs/common';
import type {
  AuthenticationRegistry,
  OidcProfile,
} from '@nestjs/authentication';
import type { UsersRepository } from '../../users/users.repository.js';
import { AccountLinker } from './account-linker.handler.js';

const GOOGLE = {
  provider: 'google',
  subject: '1098',
  email: 'ada@example.com',
  emailVerified: true,
  claims: {},
} as OidcProfile;

const tokens = { accessToken: 'access' };

const createLinker = () => {
  const users = {
    findByIdentity: vi.fn(),
    linkIdentity: vi.fn(),
    findByEmail: vi.fn(),
    create: vi.fn(),
  };
  const registry = { registerHandler: vi.fn() };
  const linker = new AccountLinker(
    users as unknown as UsersRepository,
    registry as unknown as AuthenticationRegistry,
  );

  return { linker, users, registry };
};

describe('AccountLinker', () => {
  it('registers itself for the feature', () => {
    const { linker, registry } = createLinker();

    expect(registry.registerHandler).toHaveBeenCalledWith('oidc', linker);
  });

  it('signs in the user a returning identity is linked to', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue({ id: 'user' });

    await expect(linker.resolveUser(GOOGLE, tokens, {})).resolves.toEqual({
      id: 'user',
    });
    expect(users.create).not.toHaveBeenCalled();
  });

  it('creates and links an account for a verified, new address', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);
    users.findByEmail.mockResolvedValue(undefined);
    users.create.mockResolvedValue({ id: 'user' });
    users.linkIdentity.mockResolvedValue({ id: 'user' });

    await expect(linker.resolveUser(GOOGLE, tokens, {})).resolves.toEqual({
      id: 'user',
    });
    expect(users.create).toHaveBeenCalledWith({
      email: 'ada@example.com',
      passwordHash: null,
      emailVerified: true,
    });
    expect(users.linkIdentity).toHaveBeenCalledWith('user', 'google', '1098');
  });

  it('refuses an address the provider did not verify', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);

    await expect(
      linker.resolveUser({ ...GOOGLE, emailVerified: false }, tokens, {}),
    ).resolves.toBeNull();
    expect(users.findByEmail).not.toHaveBeenCalled();
  });

  it('refuses a profile without an address', async () => {
    const { linker } = createLinker();

    await expect(
      linker.resolveUser({ ...GOOGLE, email: undefined }, tokens, {}),
    ).resolves.toBeNull();
  });

  it('links an identity by an address the account verified too', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);
    users.findByEmail.mockResolvedValue({ id: 'user', emailVerified: true });
    users.linkIdentity.mockResolvedValue({ id: 'user' });

    await expect(linker.resolveUser(GOOGLE, tokens, {})).resolves.toEqual({
      id: 'user',
    });
    expect(users.linkIdentity).toHaveBeenCalledWith('user', 'google', '1098');
  });

  it('asks for a password sign-in when the account never verified the address', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);
    users.findByEmail.mockResolvedValue({ id: 'user', emailVerified: false });

    await expect(linker.resolveUser(GOOGLE, tokens, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(users.linkIdentity).not.toHaveBeenCalled();
  });

  it('links to the signed-in user in a link flow', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);
    users.linkIdentity.mockResolvedValue({ id: 'user' });

    await expect(
      linker.resolveUser(GOOGLE, tokens, { linkTo: { id: 'user' } }),
    ).resolves.toEqual({ id: 'user' });
    expect(users.linkIdentity).toHaveBeenCalledWith('user', 'google', '1098');
  });

  it('refuses to move an identity another user already linked', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue({ id: 'other' });

    const attempt = linker.resolveUser(GOOGLE, tokens, {
      linkTo: { id: 'user' },
    });

    await expect(attempt).rejects.toBeInstanceOf(ConflictException);
    expect(users.linkIdentity).not.toHaveBeenCalled();
  });

  it('refuses when a link flow cannot read its user back', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);
    users.linkIdentity.mockResolvedValue(undefined);

    await expect(
      linker.resolveUser(GOOGLE, tokens, { linkTo: { id: 'gone' } }),
    ).resolves.toBeNull();
  });

  it('refuses when a new account cannot be linked', async () => {
    const { linker, users } = createLinker();
    users.findByIdentity.mockResolvedValue(undefined);
    users.findByEmail.mockResolvedValue(undefined);
    users.create.mockResolvedValue({ id: 'user' });
    users.linkIdentity.mockResolvedValue(undefined);

    await expect(linker.resolveUser(GOOGLE, tokens, {})).resolves.toBeNull();
  });
});
