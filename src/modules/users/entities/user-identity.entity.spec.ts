import { getMetadataArgsStorage } from 'typeorm';
import { UserEntity } from './user.entity.js';
import { UserIdentityEntity } from './user-identity.entity.js';

describe('UserIdentityEntity', () => {
  const metadata = getMetadataArgsStorage();

  it('maps to the user_identities table', () => {
    const table = metadata.tables.find((t) => t.target === UserIdentityEntity);

    expect(table?.name).toBe('user_identities');
  });

  it('keys an identity by provider and subject', () => {
    const columns = metadata.columns.filter(
      (c) => c.target === UserIdentityEntity,
    );

    expect(
      columns
        .filter((column) => column.options.primary)
        .map((column) => column.propertyName),
    ).toEqual(['provider', 'subject']);
  });

  it('indexes the account a link belongs to', () => {
    const index = metadata.indices.find(
      (i) =>
        i.target === UserIdentityEntity &&
        i.name === 'user_identities_user_id_idx',
    );

    expect(index?.columns).toEqual(['userId']);
  });

  it('deletes the links of a deleted account', () => {
    const relation = metadata.relations.find(
      (r) => r.target === UserIdentityEntity && r.propertyName === 'user',
    );

    expect(relation?.relationType).toBe('many-to-one');
    expect(relation?.options.onDelete).toBe('CASCADE');

    const target = relation?.type as () => unknown;

    expect(target()).toBe(UserEntity);
    expect(metadata.tables.some((t) => t.target === UserEntity)).toBe(true);
  });
});
