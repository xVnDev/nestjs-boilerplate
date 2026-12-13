import { getMetadataArgsStorage } from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity.js';
import { ApiKeyEntity } from './api-key.entity.js';

describe('ApiKeyEntity', () => {
  const metadata = getMetadataArgsStorage();

  it('maps to the api_keys table', () => {
    const table = metadata.tables.find((t) => t.target === ApiKeyEntity);

    expect(table?.name).toBe('api_keys');
  });

  it('keys a key by its public id', () => {
    const column = metadata.columns.find(
      (c) => c.target === ApiKeyEntity && c.propertyName === 'id',
    );

    expect(column?.options.type).toBe('text');
    expect(column?.options.primary).toBe(true);
  });

  it('stores the sha-256 of the secret, never the secret', () => {
    const column = metadata.columns.find(
      (c) => c.target === ApiKeyEntity && c.propertyName === 'hash',
    );

    expect(column?.options.type).toBe('text');
    expect(column?.options.name).toBeUndefined();
  });

  it('stores the account the key belongs to', () => {
    const column = metadata.columns.find(
      (c) => c.target === ApiKeyEntity && c.propertyName === 'userId',
    );

    expect(column?.options.name).toBe('user_id');
    expect(column?.options.type).toBe('uuid');
  });

  it('stores when the key was created and when it stops working', () => {
    const columns = metadata.columns.filter((c) => c.target === ApiKeyEntity);

    const createdAt = columns.find((c) => c.propertyName === 'createdAt');
    const expiresAt = columns.find((c) => c.propertyName === 'expiresAt');

    expect(createdAt?.options.name).toBe('created_at');
    expect(createdAt?.options.type).toBe('timestamptz');
    expect(expiresAt?.options.name).toBe('expires_at');
    expect(expiresAt?.options.type).toBe('timestamptz');
  });

  it('leaves no column nullable', () => {
    const columns = metadata.columns.filter((c) => c.target === ApiKeyEntity);

    expect(columns).toHaveLength(5);

    for (const column of columns) {
      expect(column.options.nullable).toBeUndefined();
    }
  });

  it('indexes the account the keys are listed by', () => {
    const index = metadata.indices.find(
      (i) => i.target === ApiKeyEntity && i.name === 'api_keys_user_id_idx',
    );

    expect(index?.columns).toEqual(['userId']);
  });

  it('deletes the keys of a deleted account', () => {
    const relation = metadata.relations.find(
      (r) => r.target === ApiKeyEntity && r.propertyName === 'user',
    );

    expect(relation?.relationType).toBe('many-to-one');
    expect(relation?.options.onDelete).toBe('CASCADE');

    const target = relation?.type as () => unknown;

    expect(target()).toBe(UserEntity);
  });

  it('joins the account on its user_id column', () => {
    const join = metadata.joinColumns.find(
      (j) => j.target === ApiKeyEntity && j.propertyName === 'user',
    );

    expect(join?.name).toBe('user_id');
  });
});
