import { getMetadataArgsStorage } from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity.js';
import { PasskeyEntity } from './passkey.entity.js';

describe('PasskeyEntity', () => {
  const metadata = getMetadataArgsStorage();

  it('maps to the passkeys table', () => {
    const table = metadata.tables.find((t) => t.target === PasskeyEntity);

    expect(table?.name).toBe('passkeys');
  });

  it('keys a passkey by the credential id', () => {
    const column = metadata.columns.find(
      (c) => c.target === PasskeyEntity && c.propertyName === 'id',
    );

    expect(column?.options.type).toBe('varchar');
    expect(column?.options.length).toBe(255);
    expect(column?.options.primary).toBe(true);
  });

  it('stores the counter as a bigint', () => {
    const column = metadata.columns.find(
      (c) => c.target === PasskeyEntity && c.propertyName === 'counter',
    );

    expect(column?.options.type).toBe('bigint');
  });

  it('indexes the account a passkey belongs to', () => {
    const index = metadata.indices.find(
      (i) => i.target === PasskeyEntity && i.name === 'passkeys_user_id_idx',
    );

    expect(index?.columns).toEqual(['userId']);
  });

  it('leaves the values a passkey may not carry nullable', () => {
    const columns = metadata.columns.filter((c) => c.target === PasskeyEntity);

    for (const propertyName of ['transports', 'lastUsedAt']) {
      expect(
        columns.find((column) => column.propertyName === propertyName)?.options
          .nullable,
      ).toBe(true);
    }
  });

  it('deletes the passkeys of a deleted account', () => {
    const relation = metadata.relations.find(
      (r) => r.target === PasskeyEntity && r.propertyName === 'user',
    );

    expect(relation?.relationType).toBe('many-to-one');
    expect(relation?.options.onDelete).toBe('CASCADE');

    const target = relation?.type as () => unknown;

    expect(target()).toBe(UserEntity);
  });
});
