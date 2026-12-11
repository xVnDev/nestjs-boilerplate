import { NotFoundException } from '@nestjs/common';
import type { User } from '../users.types.js';
import { UsersController } from './users.controller.js';
import type { UsersRepository } from '../users.repository.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: true,
  roles: ['customer'],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const createController = () => {
  const users = {
    list: vi.fn(),
    findById: vi.fn(),
    updateRoles: vi.fn(),
  };
  const controller = new UsersController(users as unknown as UsersRepository);

  return { controller, users };
};

describe('UsersController', () => {
  it('lists the accounts', async () => {
    const { controller, users } = createController();
    users.list.mockResolvedValue([user]);

    await expect(controller.findAll()).resolves.toEqual({ users: [user] });
  });

  it('reads one account', async () => {
    const { controller, users } = createController();
    users.findById.mockResolvedValue(user);

    await expect(controller.findOne('user')).resolves.toBe(user);
    expect(users.findById).toHaveBeenCalledWith('user');
  });

  it('answers 404 for a missing account', async () => {
    const { controller } = createController();

    await expect(controller.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('replaces the roles of an account', async () => {
    const { controller, users } = createController();
    users.updateRoles.mockResolvedValue(true);
    users.findById.mockResolvedValue({ ...user, roles: ['staff'] });

    await expect(
      controller.updateRoles('user', { roles: ['staff'] }),
    ).resolves.toEqual({ ...user, roles: ['staff'] });
    expect(users.updateRoles).toHaveBeenCalledWith('user', ['staff']);
  });

  it('answers 404 when the account is gone', async () => {
    const { controller, users } = createController();
    users.updateRoles.mockResolvedValue(false);

    await expect(
      controller.updateRoles('missing', { roles: ['staff'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('answers 404 when the account vanishes after the update', async () => {
    const { controller, users } = createController();
    users.updateRoles.mockResolvedValue(true);

    await expect(
      controller.updateRoles('user', { roles: ['staff'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
