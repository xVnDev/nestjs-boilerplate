/**
 * @file Unit tests for the versioned secrets migration.
 */

import { describe, expect, it, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { AddVersionedSecretsTable1795719746301 } from './1795719746301-add-versioned-secrets-table.js';

describe('AddVersionedSecretsTable1795719746301', () => {
  it('creates the encrypted table and its indexes on up', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddVersionedSecretsTable1795719746301();
    expect(migration.name).toBe('AddVersionedSecretsTable1795719746301');
    await migration.up({ query } as unknown as QueryRunner);
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[0][0]).toContain(
      'CREATE TABLE "versioned_secrets"',
    );
    expect(query.mock.calls[0][0]).toContain('"ciphertext" text NOT NULL');
    expect(query.mock.calls[0][0]).not.toContain('value');
    expect(query.mock.calls[1][0]).toContain(
      'CREATE UNIQUE INDEX "UQ_versioned_secrets_purpose_version"',
    );
    expect(query.mock.calls[2][0]).toContain(
      'CREATE INDEX "IDX_versioned_secrets_purpose_active"',
    );
  });

  it('drops indexes and table on down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    await new AddVersionedSecretsTable1795719746301().down({
      query,
    } as unknown as QueryRunner);
    expect(query.mock.calls.map((call) => call[0])).toEqual([
      'DROP INDEX "public"."IDX_versioned_secrets_purpose_active"',
      'DROP INDEX "public"."UQ_versioned_secrets_purpose_version"',
      'DROP TABLE "versioned_secrets"',
    ]);
  });
});
