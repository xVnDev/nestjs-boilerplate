import type { User } from '../users.types.js';
import { MeController } from './me.controller.js';

describe('MeController', () => {
  it('returns the signed-in account', () => {
    const user: User = {
      id: 'user',
      email: 'ada@example.com',
      emailVerified: true,
      roles: ['customer'],
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    };

    const users = { updateEmail: vi.fn(), findById: vi.fn() };
    expect(new MeController(users as never).find(user)).toBe(user);
  });
});
