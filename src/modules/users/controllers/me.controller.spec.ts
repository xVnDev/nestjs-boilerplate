import type { User } from '../users.types.js';
import { MeController } from './me.controller.js';

describe('MeController', () => {
  const user: User = {
    id: 'user',
    email: 'ada@example.com',
    emailVerified: true,
    roles: ['customer'],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('returns the signed-in account', () => {
    const users = { updateEmail: vi.fn(), findById: vi.fn() };
    expect(new MeController(users as never).find(user)).toBe(user);
  });

  it('updates the email after MFA-verified access', async () => {
    const users = {
      updateEmail: vi.fn().mockResolvedValue(undefined),
      findById: vi.fn().mockResolvedValue({
        ...user,
        email: 'new@example.com',
        emailVerified: false,
      }),
    };
    const controller = new MeController(users as never);

    await expect(
      controller.updateEmail(user, { email: 'new@example.com' } as never),
    ).resolves.toMatchObject({
      email: 'new@example.com',
      emailVerified: false,
    });
    expect(users.updateEmail).toHaveBeenCalledWith('user', 'new@example.com');
  });
});
