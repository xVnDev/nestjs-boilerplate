import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import {
  SECURITY_EVENT,
  SecurityEventType,
} from '../../auth/events/security-events.js';
import type { User } from '../users.types.js';
import { MeController } from './me.controller.js';

const request = {
  ip: '203.0.113.7',
  headers: { 'user-agent': 'vitest' },
} as unknown as Request;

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
    const events = { emit: vi.fn() };
    expect(
      new MeController(users as never, events as unknown as EventEmitter2).find(
        user,
      ),
    ).toBe(user);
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
    const events = { emit: vi.fn() };
    const controller = new MeController(
      users as never,
      events as unknown as EventEmitter2,
    );

    await expect(
      controller.updateEmail(
        user,
        { email: 'new@example.com' } as never,
        request,
      ),
    ).resolves.toMatchObject({
      email: 'new@example.com',
      emailVerified: false,
    });
    expect(users.updateEmail).toHaveBeenCalledWith('user', 'new@example.com');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.emailChanged,
        userId: 'user',
        ip: '203.0.113.7',
        userAgent: 'vitest',
        metadata: { email: 'new@example.com' },
      }),
    );
  });
});
