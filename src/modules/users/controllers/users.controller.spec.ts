import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import type { User } from '../users.types.js';
import { UsersController } from './users.controller.js';
import type { UsersRepository } from '../users.repository.js';
import { encodeUsersCursor } from '../users-cursor.util.js';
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
  it('lists a page of accounts and the cursor that follows it', async () => {
    const { controller, users } = createController();
    const nextCursor = {
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      id: 'user',
    };
    users.list.mockResolvedValue({ users: [user], nextCursor });

    await expect(controller.findAll({ limit: 20 })).resolves.toEqual({
      users: [user],
      nextCursor: encodeUsersCursor(nextCursor),
    });
    expect(users.list).toHaveBeenCalledWith({ limit: 20, cursor: undefined });
  });

  it('answers the last page without a cursor', async () => {
    const { controller, users } = createController();
    users.list.mockResolvedValue({ users: [user], nextCursor: null });

    await expect(controller.findAll({ limit: 20 })).resolves.toEqual({
      users: [user],
      nextCursor: null,
    });
  });

  it('pages on from the cursor the request sends back', async () => {
    const { controller, users } = createController();
    const cursor = {
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      id: '019b0f6e-6b3a-7c1e-9e0a-1b2c3d4e5f60',
    };
    users.list.mockResolvedValue({ users: [], nextCursor: null });

    await controller.findAll({
      limit: 5,
      cursor: encodeUsersCursor(cursor),
    });

    expect(users.list).toHaveBeenCalledWith({ limit: 5, cursor });
  });

  it('refuses a cursor this route did not issue', async () => {
    const { controller, users } = createController();

    const refusal = controller.findAll({ limit: 20, cursor: 'not-a-cursor' });

    await expect(refusal).rejects.toBeInstanceOf(BadRequestException);
    await expect(refusal).rejects.toMatchObject({
      response: {
        errorCode: 'validation_failed',
        details: [{ field: 'cursor', code: 'validation.invalid_value' }],
      },
    });
    expect(users.list).not.toHaveBeenCalled();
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
