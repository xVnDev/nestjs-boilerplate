import { getMetadataArgsStorage } from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity.js';
import { PasskeyChallengeEntity } from './passkey-challenge.entity.js';

describe('PasskeyChallengeEntity', () => {
  const metadata = getMetadataArgsStorage();

  it('maps to the passkey_challenges table', () => {
    const table = metadata.tables.find(
      (t) => t.target === PasskeyChallengeEntity,
    );

    expect(table?.name).toBe('passkey_challenges');
  });

  it('keys a challenge by the hashed challenge', () => {
    const column = metadata.columns.find(
      (c) => c.target === PasskeyChallengeEntity && c.propertyName === 'id',
    );

    expect(column?.options.type).toBe('varchar');
    expect(column?.options.length).toBe(64);
    expect(column?.options.primary).toBe(true);
  });

  it('leaves a challenge without an account nullable', () => {
    const columns = metadata.columns.filter(
      (c) => c.target === PasskeyChallengeEntity,
    );

    for (const propertyName of ['userId', 'userHandle']) {
      expect(
        columns.find((column) => column.propertyName === propertyName)?.options
          .nullable,
      ).toBe(true);
    }
  });

  it('indexes the expiry the store trims on', () => {
    const index = metadata.indices.find(
      (i) =>
        i.target === PasskeyChallengeEntity &&
        i.name === 'passkey_challenges_expires_at_idx',
    );

    expect(index?.columns).toEqual(['expiresAt']);
  });

  it('deletes the challenges of a deleted account', () => {
    const relation = metadata.relations.find(
      (r) => r.target === PasskeyChallengeEntity && r.propertyName === 'user',
    );

    expect(relation?.relationType).toBe('many-to-one');
    expect(relation?.options.onDelete).toBe('CASCADE');
    expect(relation?.options.nullable).toBe(true);

    const target = relation?.type as () => unknown;

    expect(target()).toBe(UserEntity);
  });
});
