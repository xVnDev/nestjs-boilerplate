/**
 * @file Unit tests and conformance for the encrypted TypeORM secret store.
 */

import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import type {
  CipherEnvelope,
  EncryptionService,
} from '../../shared/ports/encryption-service.port.js';
import { defineVersionedSecretStoreConformance } from '../../../../test/conformance/versioned-secret-store.conformance.js';
import type { VersionedSecretOrmEntity } from './versioned-secret.orm-entity.js';
import { VersionedSecretStoreTypeOrmAdapter } from './versioned-secret-store.typeorm.adapter.js';

class FakeRepository {
  public readonly rows: VersionedSecretOrmEntity[] = [];

  public readonly insert = vi.fn(async (row: any) => {
    this.rows.push({
      ...row,
      id: `row-${this.rows.length + 1}`,
    } as VersionedSecretOrmEntity);
    return { raw: [], generatedMaps: [], identifiers: [] };
  });

  public readonly update = vi.fn(async (where: any, patch: any) => {
    const affected = this.rows.filter((row) => this.matches(row, where));
    for (const row of affected) Object.assign(row, patch);
    return { affected: affected.length, raw: [], generatedMaps: [] };
  });

  public readonly delete = vi.fn(async (where: any) => {
    const remaining = this.rows.filter((row) => !this.matches(row, where));
    const affected = this.rows.length - remaining.length;
    this.rows.splice(0, this.rows.length, ...remaining);
    return { affected, raw: [] };
  });

  public readonly findOne = vi.fn(async (options: any) => {
    let rows = this.rows.filter((row) => this.matches(row, options?.where));
    if (options?.order?.version === 'DESC') {
      rows = [...rows].sort((a, b) => b.version - a.version);
    }
    return rows[0] ?? null;
  });

  private matches(row: VersionedSecretOrmEntity, where: any = {}): boolean {
    return Object.entries(where).every(
      ([key, value]) => (row as any)[key] === value,
    );
  }
}

function makeEncryption(): EncryptionService {
  return {
    encrypt: vi.fn(async (plaintext: string): Promise<CipherEnvelope> => ({
      kid: 'v1',
      iv: 'iv',
      authTag: 'tag',
      ciphertext: Buffer.from(plaintext, 'utf8').toString('base64'),
    })),
    decrypt: vi.fn(async (envelope: CipherEnvelope) => {
      if (envelope.authTag !== 'tag') {
        throw new Error('tampered ciphertext');
      }
      return Buffer.from(envelope.ciphertext, 'base64').toString('utf8');
    }),
  };
}

function adapterWith(
  repository: FakeRepository,
  encryption = makeEncryption(),
): VersionedSecretStoreTypeOrmAdapter {
  return new VersionedSecretStoreTypeOrmAdapter(
    repository as unknown as Repository<VersionedSecretOrmEntity>,
    encryption,
  );
}

defineVersionedSecretStoreConformance([
  {
    name: 'TypeORM',
    create: () => adapterWith(new FakeRepository()),
  },
]);

describe('VersionedSecretStoreTypeOrmAdapter', () => {
  it('persists ciphertext only and decrypts on read', async () => {
    const repository = new FakeRepository();
    const encryption = makeEncryption();
    const adapter = adapterWith(repository, encryption);

    const rotated = await adapter.rotate('plain-signing-key', 'signing');

    expect(rotated.value).toBe('plain-signing-key');
    expect(repository.rows).toHaveLength(1);
    expect(repository.rows[0].ciphertext).toContain('"ciphertext"');
    expect(JSON.stringify(repository.rows)).not.toContain('plain-signing-key');
    expect((await adapter.get(1, 'signing'))?.value).toBe('plain-signing-key');
    expect((await adapter.getActive('signing'))?.value).toBe(
      'plain-signing-key',
    );
  });

  it('rejects a tampered ciphertext instead of returning it', async () => {
    const repository = new FakeRepository();
    const adapter = adapterWith(repository);
    await adapter.rotate('original', 'signing');
    const parsed = JSON.parse(repository.rows[0].ciphertext) as CipherEnvelope;
    parsed.authTag = 'bad';
    repository.rows[0].ciphertext = JSON.stringify(parsed);

    await expect(adapter.getActive('signing')).rejects.toThrow(
      'tampered ciphertext',
    );
  });

  it('promotes the newest remaining version when the active one is retired', async () => {
    const repository = new FakeRepository();
    const adapter = adapterWith(repository);
    await adapter.rotate('v1');
    await adapter.rotate('v2');
    await adapter.rotate('v3');

    await adapter.retire(3);

    expect((await adapter.getActive())?.version).toBe(2);
    expect((await adapter.get(2))?.isActive).toBe(true);
    expect(repository.rows.find((row) => row.version === 2)?.isActive).toBe(
      true,
    );
  });

  it('leaves no active version when the only version is retired', async () => {
    const repository = new FakeRepository();
    const adapter = adapterWith(repository);
    await adapter.rotate('only');

    await adapter.retire(1);

    expect(await adapter.getActive()).toBeNull();
    expect(repository.rows).toHaveLength(0);
  });

  it('is a no-op for an unknown version and keeps purposes isolated', async () => {
    const repository = new FakeRepository();
    const adapter = adapterWith(repository);
    await adapter.rotate('signing-value', 'signing');
    await adapter.rotate('encryption-value', 'encryption');

    await adapter.retire(99, 'signing');

    expect((await adapter.getActive('signing'))?.value).toBe('signing-value');
    expect((await adapter.getActive('encryption'))?.value).toBe(
      'encryption-value',
    );
    expect(await adapter.get(99, 'signing')).toBeNull();
  });
});
