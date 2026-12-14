import type { EventEmitter2 } from '@nestjs/event-emitter';
import type { Request } from 'express';
import {
  SECURITY_EVENT,
  SecurityEventType,
} from '../events/security-events.js';
import type { ApiKeyAuth } from '../providers/api-key-auth.provider.js';
import type { ApiKeysRepository } from '../services/api-keys.repository.js';
import { ApiKeysController } from './api-keys.controller.js';

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const expiresAt = new Date('2027-01-01T00:00:00.000Z');
const request = {
  ip: '203.0.113.7',
  headers: { 'user-agent': 'vitest' },
} as unknown as Request;

const createController = () => {
  const apiKeys = {
    create: vi.fn(),
    listByUser: vi.fn(),
    revoke: vi.fn(),
  };
  const apiKeyAuth = { generate: vi.fn() };
  const events = { emit: vi.fn() };
  const controller = new ApiKeysController(
    apiKeys as unknown as ApiKeysRepository,
    apiKeyAuth as unknown as ApiKeyAuth,
    events as unknown as EventEmitter2,
  );

  return { controller, apiKeys, apiKeyAuth, events };
};

describe('ApiKeysController', () => {
  it('creates a key that expires in ninety days, and returns it once', async () => {
    const { controller, apiKeys, apiKeyAuth, events } = createController();
    apiKeyAuth.generate.mockReturnValue({
      key: 'cat_id_secret',
      id: 'id',
      hash: 'hash',
    });

    const result = await controller.create(
      'user',
      { name: 'Deploy script', scopes: ['read'] },
      request,
    );

    expect(result).toEqual({
      id: 'id',
      key: 'cat_id_secret',
      name: 'Deploy script',
      scopes: ['read'],
      createdAt: expect.any(Date),
      expiresAt: expect.any(Date),
      lastUsedAt: null,
      revokedAt: null,
    });
    expect(result.expiresAt.getTime() - result.createdAt.getTime()).toBe(
      90 * 24 * 60 * 60 * 1000,
    );
    expect(apiKeys.create).toHaveBeenCalledWith({
      id: 'id',
      userId: 'user',
      hash: 'hash',
      name: 'Deploy script',
      scopes: ['read'],
      createdAt: result.createdAt,
      expiresAt: result.expiresAt,
    });
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.apiKeyCreated,
        userId: 'user',
        ip: '203.0.113.7',
        userAgent: 'vitest',
        metadata: { apiKeyId: 'id' },
      }),
    );
  });

  it('gives a key without a name the default scopes', async () => {
    const { controller, apiKeyAuth } = createController();
    apiKeyAuth.generate.mockReturnValue({
      key: 'cat_id_secret',
      id: 'id',
      hash: 'hash',
    });

    const result = await controller.create('user', {}, request);

    expect(result.name).toBeNull();
    expect(result.scopes).toEqual(['read', 'write']);
  });

  it("lists the account's keys without their hashes", async () => {
    const { controller, apiKeys } = createController();
    apiKeys.listByUser.mockResolvedValue([
      {
        id: 'id',
        userId: 'user',
        hash: 'hash',
        name: 'Deploy script',
        scopes: ['read'],
        createdAt,
        expiresAt,
        lastUsedAt: null,
        revokedAt: null,
      },
    ]);

    await expect(controller.list('user')).resolves.toEqual([
      {
        id: 'id',
        name: 'Deploy script',
        scopes: ['read'],
        createdAt,
        expiresAt,
        lastUsedAt: null,
        revokedAt: null,
      },
    ]);
    expect(apiKeys.listByUser).toHaveBeenCalledWith('user');
  });

  it("revokes the account's key", async () => {
    const { controller, apiKeys, events } = createController();
    apiKeys.revoke.mockResolvedValue(true);

    await expect(
      controller.revoke('user', 'id', request),
    ).resolves.toBeUndefined();
    expect(apiKeys.revoke).toHaveBeenCalledWith('id', 'user');
    expect(events.emit).toHaveBeenCalledWith(
      SECURITY_EVENT,
      expect.objectContaining({
        type: SecurityEventType.apiKeyRevoked,
        userId: 'user',
        metadata: { apiKeyId: 'id' },
      }),
    );
  });

  it('answers another account key, or an unknown one, with a 404', async () => {
    const { controller, apiKeys, events } = createController();
    apiKeys.revoke.mockResolvedValue(false);

    await expect(
      controller.revoke('user', 'id', request),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(events.emit).not.toHaveBeenCalled();
  });
});
