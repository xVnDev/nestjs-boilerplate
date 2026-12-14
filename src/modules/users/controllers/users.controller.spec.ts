import { NotFoundException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import type { User } from '../users.types.js';
import { UsersController } from './users.controller.js';
import type { UsersRepository } from '../users.repository.js';
import {
  SECURITY_EVENT,
  SecurityEventType,
} from '../../auth/events/security-events.js';

const user: User = {
  id: 'user',
  email: 'ada@example.com',
  emailVerified: true,
  roles: ['customer'],
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const actor: User = { ...user, id: 'admin', roles: ['admin'] };

const request = {
  ip: '203.0.113.7',
  headers: { 'user-agent': 'vitest' },
} as unknown as Request;

const createController = () => {
  const users = {
    list: vi.fn(),
    findById: vi.fn(),
    updateRoles: vi.fn(),
  };
  const events = { emit: vi.fn() };
  const controller = new UsersController(
    users as unknown as UsersRepository,
    events as unknown as EventEmitter2,
  );

  return { controller, users, events };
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
    const { controller, users, events } = createController();
    users.updateRoles.mockResolvedValue(true);
    users.findById.mockResolvedValue({ ...user, roles: ['staff'] });

    await expect(
      controller.updateRoles('user', { roles: ['staff'] }, actor, request),
    ).resolves.toEqual({ ...user, roles: ['staff'] });
    expect(users.updateRoles).toHaveBeenCalledWith('user', ['staff']);
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.rolesChanged,
        userId: 'user',
        ip: '203.0.113.7',
        userAgent: 'vitest',
        metadata: { roles: ['staff'], actorId: 'admin' },
      }),
    );
  });

  it('answers 404 when the account is gone', async () => {
    const { controller, users, events } = createController();
    users.updateRoles.mockResolvedValue(false);

    await expect(
      controller.updateRoles('missing', { roles: ['staff'] }, actor, request),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(users.findById).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });

  it('answers 404 when the account vanishes after the update', async () => {
    const { controller, users, events } = createController();
    users.updateRoles.mockResolvedValue(true);

    await expect(
      controller.updateRoles('user', { roles: ['staff'] }, actor, request),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(events.emit).not.toHaveBeenCalled();
  });
});
