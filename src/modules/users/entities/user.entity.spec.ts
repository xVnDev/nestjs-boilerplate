import { getMetadataArgsStorage } from 'typeorm';
import { UserEntity } from './user.entity.js';

describe('UserEntity', () => {
  const metadata = getMetadataArgsStorage();

  it('maps to the users table', () => {
    const table = metadata.tables.find((t) => t.target === UserEntity);

    expect(table?.name).toBe('users');
  });

  it('uses a uuidv7 primary key', () => {
    const column = metadata.columns.find(
      (c) => c.target === UserEntity && c.propertyName === 'id',
    );

    expect(column?.options.type).toBe('uuid');
    expect(column?.options.primary).toBe(true);
    expect(column?.options.default).toEqual(expect.any(Function));
    expect((column?.options.default as () => string)()).toBe('uuidv7()');
  });

  it('enforces email uniqueness only for non-deleted users', () => {
    const index = metadata.indices.find(
      (i) => i.target === UserEntity && i.name === 'users_email_key',
    );

    expect(index?.columns).toEqual(['email']);
    expect(index?.unique).toBe(true);
    expect(index?.where).toBe('"deleted_at" IS NULL');
  });

  it('stores the soft-delete marker', () => {
    const column = metadata.columns.find(
      (c) => c.target === UserEntity && c.propertyName === 'deletedAt',
    );

    expect(column?.options.name).toBe('deleted_at');
    expect(column?.options.nullable).toBe(true);
    expect(column?.mode).toBe('deleteDate');
  });

  it('records when the password last changed', () => {
    const column = metadata.columns.find(
      (c) => c.target === UserEntity && c.propertyName === 'passwordChangedAt',
    );

    expect(column?.options.name).toBe('password_changed_at');
    expect(column?.options.type).toBe('timestamptz');
    expect(column?.options.nullable).toBe(true);
  });

  it('records the last sign-in and the disable time', () => {
    for (const [property, name] of [
      ['lastLoginAt', 'last_login_at'],
      ['disabledAt', 'disabled_at'],
      ['emailVerifiedAt', 'email_verified_at'],
    ] as const) {
      const column = metadata.columns.find(
        (c) => c.target === UserEntity && c.propertyName === property,
      );

      expect(column?.options.name).toBe(name);
      expect(column?.options.type).toBe('timestamptz');
      expect(column?.options.nullable).toBe(true);
    }
  });
});
