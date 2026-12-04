/**
 * @file Encrypted Postgres versioned secret store adapter.
 *
 * Plaintext never reaches the repository: values are encrypted through the
 * shared `ENCRYPTION_SERVICE` port before insert and decrypted after read.
 */

import { Injectable } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type {
  CipherEnvelope,
  EncryptionService,
} from '../../shared/ports/encryption-service.port.js';
import type {
  VersionedSecretPurpose,
  VersionedSecretStore,
} from '../domain/ports/versioned-secret-store.port.js';
import { VersionedSecret } from '../domain/value-objects/versioned-secret.vo.js';
import type { VersionedSecretOrmEntity } from './versioned-secret.orm-entity.js';

const DEFAULT_PURPOSE = 'default';

function encodeEnvelope(envelope: CipherEnvelope): string {
  return JSON.stringify(envelope);
}

function decodeEnvelope(value: string): CipherEnvelope {
  return JSON.parse(value) as CipherEnvelope;
}

@Injectable()
export class VersionedSecretStoreTypeOrmAdapter implements VersionedSecretStore {
  public constructor(
    private readonly repository: Repository<VersionedSecretOrmEntity>,
    private readonly encryption: EncryptionService,
  ) {}

  public async getActive(
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<VersionedSecret | null> {
    const row = await this.repository.findOne({
      where: { purpose, isActive: true } as any,
      order: { version: 'DESC' } as any,
    });
    return row ? this.toDomain(row) : null;
  }

  public async get(
    version: number,
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<VersionedSecret | null> {
    const row = await this.repository.findOne({
      where: { purpose, version } as any,
    });
    return row ? this.toDomain(row) : null;
  }

  public async rotate(
    value: string,
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<VersionedSecret> {
    const latest = await this.repository.findOne({
      where: { purpose } as any,
      order: { version: 'DESC' } as any,
    });
    const version = (latest?.version ?? 0) + 1;
    const envelope = await this.encryption.encrypt(value);
    const ciphertext = encodeEnvelope(envelope);
    const createdAt = new Date();

    await this.repository.update(
      { purpose, isActive: true } as any,
      { isActive: false } as any,
    );
    await this.repository.insert({
      purpose,
      version,
      ciphertext,
      createdAt,
      isActive: true,
    } as any);

    return VersionedSecret.create({
      version,
      value,
      createdAt,
      isActive: true,
    });
  }

  public async retire(
    version: number,
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<void> {
    const result = await this.repository.delete({
      purpose,
      version,
    } as any);
    if (!result?.affected) return;

    const active = await this.repository.findOne({
      where: { purpose, isActive: true } as any,
    });
    if (active) return;

    const newest = await this.repository.findOne({
      where: { purpose } as any,
      order: { version: 'DESC' } as any,
    });
    if (!newest) return;

    await this.repository.update(
      { purpose, version: newest.version } as any,
      { isActive: true } as any,
    );
  }

  private async toDomain(
    row: VersionedSecretOrmEntity,
  ): Promise<VersionedSecret> {
    const value = await this.encryption.decrypt(decodeEnvelope(row.ciphertext));
    return VersionedSecret.create({
      version: row.version,
      value,
      createdAt: row.createdAt,
      isActive: row.isActive,
    });
  }
}
