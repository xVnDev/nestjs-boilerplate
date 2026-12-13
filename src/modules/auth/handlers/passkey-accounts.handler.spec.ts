import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { UsersRepository } from '../../users/users.repository.js';
import { PasskeyAccounts } from './passkey-accounts.handler.js';

const createHandler = () => {
  const users = { findById: vi.fn() };
  const registry = { registerHandler: vi.fn() };
  const handler = new PasskeyAccounts(
    users as unknown as UsersRepository,
    registry as unknown as AuthenticationRegistry,
  );

  return { handler, users, registry };
};

describe('PasskeyAccounts', () => {
  it('registers itself for the feature', () => {
    const { handler, registry } = createHandler();

    expect(registry.registerHandler).toHaveBeenCalledWith('passkey', handler);
  });

  it('resolves the account the passkey belongs to', async () => {
    const { handler, users } = createHandler();
    users.findById.mockResolvedValue({ id: 'user' });

    await expect(handler.resolveUser('user')).resolves.toEqual({ id: 'user' });
  });

  it('refuses an account that no longer exists', async () => {
    const { handler, users } = createHandler();
    users.findById.mockResolvedValue(undefined);

    await expect(handler.resolveUser('gone')).resolves.toBeNull();
  });
});
