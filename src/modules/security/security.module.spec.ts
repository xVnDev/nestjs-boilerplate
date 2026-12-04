/**
 * @file Unit tests for SecurityModule wiring.
 */

import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { ENCRYPTION_SERVICE } from '../shared/ports/tokens.js';
import { isDatabaseConfigured } from '../../common/config/database.config.js';
import { PersistenceModule } from '../shared/infrastructure/persistence/persistence.module.js';
import { VersionedSecretOrmEntity } from './adapters/versioned-secret.orm-entity.js';
import { VersionedSecretStoreMemoryAdapter } from './adapters/versioned-secret-store.memory.adapter.js';
import { VersionedSecretStoreTypeOrmAdapter } from './adapters/versioned-secret-store.typeorm.adapter.js';
import { SecretRotationService } from './application/secret-rotation.service.js';
import { VERSIONED_SECRET_STORE } from './domain/ports/versioned-secret-store.port.js';
import { SecurityModule } from './security.module.js';

describe('SecurityModule', () => {
  it('wires the versioned secret store and rotation service with the memory fallback', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        SecurityModule,
      ],
    }).compile();

    expect(moduleRef.get(VERSIONED_SECRET_STORE)).toBeInstanceOf(
      VersionedSecretStoreMemoryAdapter,
    );
    expect(moduleRef.get(SecretRotationService)).toBeInstanceOf(
      SecretRotationService,
    );

    const rotation = moduleRef.get(SecretRotationService);
    const store = moduleRef.get(VERSIONED_SECRET_STORE);
    expect(await rotation.getSigningKey()).toBeNull();
    expect(await rotation.getEncryptionKey()).toBeNull();
    expect(await store.getActive()).toBeNull();
  });

  it('wires the encrypted persistent store when a repository and encryption service exist', async () => {
    const repository = {
      findOne: vi.fn(async () => null),
      update: vi.fn(async () => ({ affected: 1 })),
      insert: vi.fn(async () => undefined),
      delete: vi.fn(async () => ({ affected: 1 })),
    };
    const encryption = {
      encrypt: vi.fn(async (value: string) => ({
        kid: 'v1',
        iv: 'iv',
        authTag: 'tag',
        ciphertext: Buffer.from(value, 'utf8').toString('base64'),
      })),
      decrypt: vi.fn(async (envelope: { ciphertext: string }) =>
        Buffer.from(envelope.ciphertext, 'base64').toString('utf8'),
      ),
    };
    const auditRepository = {
      find: vi.fn(async () => []),
      insert: vi.fn(async () => undefined),
    };

    @Global()
    @Module({
      providers: [
        // SecurityModule registers TypeOrmModule.forFeature when DATABASE_URL
        // is set. A stub DataSource keeps this unit test database-free.
        {
          provide: DataSource,
          useValue: {
            options: { type: 'postgres' },
            entityMetadatas: [],
            getRepository: (entity: unknown) =>
              entity === VersionedSecretOrmEntity
                ? repository
                : auditRepository,
          },
        },
        {
          provide: getRepositoryToken(VersionedSecretOrmEntity),
          useValue: repository,
        },
        { provide: ENCRYPTION_SERVICE, useValue: encryption },
      ],
      exports: [
        DataSource,
        getRepositoryToken(VersionedSecretOrmEntity),
        ENCRYPTION_SERVICE,
      ],
    })
    class StubSecretProvidersModule {}

    const moduleRef = await Test.createTestingModule({
      imports: [StubSecretProvidersModule, SecurityModule],
    })
      // SecurityModule imports CryptoModule, so override its provider to assert
      // that the persistent store receives the injected encryption port.
      .overrideProvider(ENCRYPTION_SERVICE)
      .useValue(encryption)
      .compile();

    expect(moduleRef.get(VERSIONED_SECRET_STORE)).toBeInstanceOf(
      VersionedSecretStoreTypeOrmAdapter,
    );

    const rotation = moduleRef.get(SecretRotationService);
    const rotated = await rotation.rotate('signing', 'signing-secret');

    expect(rotated.version).toBe(1);
    expect(encryption.encrypt).toHaveBeenCalledWith('signing-secret');
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        purpose: 'signing',
        version: 1,
        isActive: true,
        ciphertext: expect.stringContaining('"ciphertext"'),
      }),
    );
    expect(repository.update).toHaveBeenCalledWith(
      { purpose: 'signing', isActive: true },
      { isActive: false },
    );
  });
});
