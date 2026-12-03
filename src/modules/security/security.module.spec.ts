/**
 * @file Unit tests for SecurityModule wiring.
 */

import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { VERSIONED_SECRET_STORE } from './domain/ports/versioned-secret-store.port.js';
import { VersionedSecretStoreMemoryAdapter } from './adapters/versioned-secret-store.memory.adapter.js';
import { SecretRotationService } from './application/secret-rotation.service.js';
import { SecurityModule } from './security.module.js';

describe('SecurityModule', () => {
  it('wires the versioned secret store and rotation service with the memory fallback', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SecurityModule],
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
});
