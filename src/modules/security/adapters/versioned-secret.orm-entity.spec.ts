/**
 * @file Unit tests for the versioned secret TypeORM entity mapping.
 */

import { describe, expect, it } from 'vitest';
import { getMetadataArgsStorage } from 'typeorm';
import { VersionedSecretOrmEntity } from './versioned-secret.orm-entity.js';

describe('VersionedSecretOrmEntity', () => {
  it('maps the versioned_secrets table', () => {
    const storage = getMetadataArgsStorage();
    const tables = storage.filterTables(VersionedSecretOrmEntity);

    expect(tables).toHaveLength(1);
    expect(tables[0].name).toBe('versioned_secrets');
  });

  it('declares all secret columns', () => {
    const storage = getMetadataArgsStorage();
    const columns = storage.filterColumns(VersionedSecretOrmEntity);

    const byProperty = new Map(
      columns.map((column) => [column.propertyName, column]),
    );
    expect(byProperty.get('id')).toBeDefined();
    expect(byProperty.get('purpose')).toBeDefined();
    expect(byProperty.get('version')).toBeDefined();
    expect(byProperty.get('ciphertext')).toBeDefined();
    expect(byProperty.get('createdAt')).toBeDefined();
    expect(byProperty.get('isActive')).toBeDefined();
  });

  it('maps the secret value as opaque encrypted text', () => {
    const storage = getMetadataArgsStorage();
    const columns = storage.filterColumns(VersionedSecretOrmEntity);
    const byProperty = new Map(
      columns.map((column) => [column.propertyName, column]),
    );

    expect(byProperty.get('id')?.options.type).toBe('uuid');
    expect(byProperty.get('id')?.options.primary).toBe(true);
    expect(byProperty.get('purpose')?.options).toMatchObject({
      type: 'varchar',
      length: 64,
    });
    expect(byProperty.get('version')?.options.type).toBe('integer');
    expect(byProperty.get('ciphertext')?.options.type).toBe('text');
    expect(byProperty.get('createdAt')?.options.type).toBe(
      'timestamp with time zone',
    );
    expect(byProperty.get('isActive')?.options).toMatchObject({
      type: 'boolean',
      default: false,
    });
  });

  it('declares the purpose/version uniqueness and activity index', () => {
    const storage = getMetadataArgsStorage();
    const indices = storage.filterIndices(VersionedSecretOrmEntity);

    const unique = indices.find(
      (entry) => entry.name === 'UQ_versioned_secrets_purpose_version',
    );
    expect(unique).toBeDefined();
    expect(unique?.columns).toEqual(['purpose', 'version']);
    expect(unique?.unique).toBe(true);

    const index = indices.find(
      (entry) => entry.name === 'IDX_versioned_secrets_purpose_active',
    );
    expect(index).toBeDefined();
    expect(index?.columns).toEqual(['purpose', 'isActive']);
  });
});
