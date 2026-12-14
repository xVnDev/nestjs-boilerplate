import { QueryFailedError } from 'typeorm';
import { UserEntity } from './entities/user.entity.js';
import { UsersRepository } from './users.repository.js';

const uniqueViolation = () =>
  new QueryFailedError(
    'UPDATE users',
    [],
    Object.assign(new Error(), { code: '23505' }),
  );

const row = (overrides: Partial<UserEntity> = {}): UserEntity =>
  ({
    id: 'user',
    email: 'ada@example.com',
    emailVerified: false,
    emailVerifiedAt: null,
    roles: ['customer'],
    passwordHash: 'scrypt$hash',
    lastLoginAt: null,
    disabledAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }) as UserEntity;

const createRepository = () => {
  const qb = {
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    getOne: vi.fn(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getMany: vi.fn(),
  };
  const repository = {
    create: vi.fn((input: Partial<UserEntity>) => input),
    save: vi.fn(async (entity: Partial<UserEntity>) => row(entity)),
    findOneBy: vi.fn(),
    update: vi.fn(),
    exists: vi.fn(),
    createQueryBuilder: vi.fn(() => qb),
  };
  const identities = {
    findOneBy: vi.fn(),
    upsert: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  const users = new UsersRepository(
    repository as unknown as ConstructorParameters<typeof UsersRepository>[0],
    identities as unknown as ConstructorParameters<typeof UsersRepository>[1],
  );

  return { users, repository, identities, qb };
};

describe('UsersRepository', () => {
  describe('create', () => {
    it('stores the address normalized, as a customer, without leaking the hash', async () => {
      const { users, repository } = createRepository();

      const user = await users.create({
        email: '  Ada@Example.com ',
        passwordHash: 'scrypt$hash',
      });

      expect(repository.create).toHaveBeenCalledWith({
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
        emailVerified: false,
        emailVerifiedAt: null,
        roles: ['customer'],
        locale: 'en',
      });
      expect(user).toEqual({
        id: 'user',
        email: 'ada@example.com',
        emailVerified: false,
        emailVerifiedAt: null,
        roles: ['customer'],
        locale: 'en',
        lastLoginAt: null,
        disabledAt: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      });
      expect(user).not.toHaveProperty('passwordHash');
    });

    it('keeps the roles and the empty hash a caller passes', async () => {
      const { users, repository } = createRepository();

      await users.create({
        email: 'ada@example.com',
        passwordHash: null,
        roles: ['staff'],
      });

      expect(repository.create).toHaveBeenCalledWith({
        email: 'ada@example.com',
        passwordHash: null,
        emailVerified: false,
        emailVerifiedAt: null,
        roles: ['staff'],
        locale: 'en',
      });
    });

    it('stores the locale of the request', async () => {
      const { users, repository } = createRepository();

      const user = await users.create({
        email: 'ada@example.com',
        passwordHash: null,
        locale: 'vi',
      });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ locale: 'vi' }),
      );
      expect(user.locale).toBe('vi');
    });

    it('stores an already verified address for an account without a password', async () => {
      const { users, repository } = createRepository();

      await users.create({
        email: 'ada@example.com',
        passwordHash: null,
        emailVerified: true,
      });

      expect(repository.create).toHaveBeenCalledWith({
        email: 'ada@example.com',
        passwordHash: null,
        emailVerified: true,
        emailVerifiedAt: expect.any(Date),
        roles: ['customer'],
        locale: 'en',
      });
    });
  });

  describe('reads', () => {
    it('finds a user by id', async () => {
      const { users, repository } = createRepository();
      repository.findOneBy.mockResolvedValue(row());

      await expect(users.findById('user')).resolves.toMatchObject({
        id: 'user',
        email: 'ada@example.com',
      });
      expect(repository.findOneBy).toHaveBeenCalledWith({ id: 'user' });
    });

    it('finds a user by the normalized address', async () => {
      const { users, repository } = createRepository();
      repository.findOneBy.mockResolvedValue(row());

      await expect(
        users.findByEmail(' Ada@Example.com'),
      ).resolves.toMatchObject({ id: 'user' });
      expect(repository.findOneBy).toHaveBeenCalledWith({
        email: 'ada@example.com',
      });
    });

    it('reports a user that does not exist', async () => {
      const { users } = createRepository();

      await expect(users.findById('missing')).resolves.toBeUndefined();
      await expect(users.findByEmail('missing@example.com')).resolves.toBe(
        undefined,
      );
    });

    it('lists the first page oldest first, without the hashes', async () => {
      const { users, repository, qb } = createRepository();
      qb.getMany.mockResolvedValue([row(), row({ id: 'other' })]);

      await expect(users.list({ limit: 20 })).resolves.toEqual({
        users: [
          expect.objectContaining({ id: 'user' }),
          expect.objectContaining({ id: 'other' }),
        ],
        nextCursor: null,
      });
      expect(repository.createQueryBuilder).toHaveBeenCalledWith('user');
      expect(qb.orderBy).toHaveBeenCalledWith('user.createdAt', 'ASC');
      expect(qb.addOrderBy).toHaveBeenCalledWith('user.id', 'ASC');
      expect(qb.take).toHaveBeenCalledWith(21);
      expect(qb.where).not.toHaveBeenCalled();
    });

    it('reads the next page after the account the cursor names', async () => {
      const { users, qb } = createRepository();
      qb.getMany.mockResolvedValue([row()]);
      const cursor = {
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        id: 'user',
      };

      await users.list({ limit: 1, cursor });

      expect(qb.where).toHaveBeenCalledWith(
        '(user.createdAt, user.id) > (:createdAt, :id)',
        cursor,
      );
      expect(qb.take).toHaveBeenCalledWith(2);
    });

    it('names the last account of the page when another page follows', async () => {
      const { users, qb } = createRepository();
      const second = row({
        id: 'other',
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
      });
      qb.getMany.mockResolvedValue([row(), second, row({ id: 'third' })]);

      await expect(users.list({ limit: 2 })).resolves.toEqual({
        users: [
          expect.objectContaining({ id: 'user' }),
          expect.objectContaining({ id: 'other' }),
        ],
        nextCursor: { createdAt: second.createdAt, id: 'other' },
      });
    });

    it('answers a single account without a next cursor', async () => {
      const { users, qb } = createRepository();
      qb.getMany.mockResolvedValue([row()]);

      await expect(users.list({ limit: 20 })).resolves.toMatchObject({
        users: [expect.objectContaining({ id: 'user' })],
        nextCursor: null,
      });
    });

    it('reads credentials with the stored hash', async () => {
      const { users, repository, qb } = createRepository();
      qb.getOne.mockResolvedValue(row());

      await expect(users.findCredentials('Ada@Example.com')).resolves.toEqual({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
      expect(repository.createQueryBuilder).toHaveBeenCalledWith('user');
      expect(qb.addSelect).toHaveBeenCalledWith('user.passwordHash');
      expect(qb.where).toHaveBeenCalledWith('user.email = :email', {
        email: 'ada@example.com',
      });
      expect(repository.findOneBy).not.toHaveBeenCalled();
    });

    it('reports credentials that do not exist', async () => {
      const { users, qb } = createRepository();
      qb.getOne.mockResolvedValue(null);

      await expect(
        users.findCredentials('missing@example.com'),
      ).resolves.toBeUndefined();
    });

    it('reads the credentials of a signed-in account by id', async () => {
      const { users, qb } = createRepository();
      qb.getOne.mockResolvedValue(row());

      await expect(users.findCredentialsById('user')).resolves.toEqual({
        id: 'user',
        email: 'ada@example.com',
        passwordHash: 'scrypt$hash',
      });
      expect(qb.where).toHaveBeenCalledWith('user.id = :id', { id: 'user' });
    });
  });

  describe('writes', () => {
    it('stores a new password hash without marking the password changed', async () => {
      const { users, repository } = createRepository();

      await users.updatePasswordHash('user', 'scrypt$new');

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user' },
        { passwordHash: 'scrypt$new' },
      );
    });

    it('marks when a new password was stored', async () => {
      const { users, repository } = createRepository();
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-13T00:00:00.000Z'));

      try {
        await users.changePassword('user', 'scrypt$new');

        expect(repository.update).toHaveBeenCalledWith(
          { id: 'user' },
          {
            passwordHash: 'scrypt$new',
            passwordChangedAt: new Date('2026-12-13T00:00:00.000Z'),
          },
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('stores a normalized address and marks it unverified', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });

      await expect(
        users.updateEmail('user', ' New@Example.com '),
      ).resolves.toBe(true);

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user' },
        {
          email: 'new@example.com',
          emailVerified: false,
          emailVerifiedAt: null,
        },
      );
    });

    it('reports an address another account holds without throwing', async () => {
      const { users, repository } = createRepository();
      repository.update.mockRejectedValue(uniqueViolation());

      await expect(
        users.updateEmail('user', 'taken@example.com'),
      ).resolves.toBe(false);
    });

    it('lets other database errors through', async () => {
      const { users, repository } = createRepository();
      const error = new Error('connection lost');
      repository.update.mockRejectedValue(error);

      await expect(users.updateEmail('user', 'new@example.com')).rejects.toBe(
        error,
      );
    });

    it('reports a driver that omits the affected count', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({});

      await expect(users.updateEmail('user', 'new@example.com')).resolves.toBe(
        false,
      );
    });

    it('marks an address verified only while the account still holds it', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });

      await expect(
        users.markEmailVerified('user', ' Ada@Example.com '),
      ).resolves.toBe(true);
      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user', email: 'ada@example.com' },
        { emailVerified: true, emailVerifiedAt: expect.any(Date) },
      );
    });

    it('reports an address that changed since the link was sent', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 0 });

      await expect(
        users.markEmailVerified('user', 'ada@example.com'),
      ).resolves.toBe(false);
    });

    it('reports a driver that omits the affected count', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({});

      await expect(
        users.markEmailVerified('user', 'ada@example.com'),
      ).resolves.toBe(false);
    });

    it('stores the language an account reads', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });

      await expect(users.updateLocale('user', 'vi')).resolves.toBe(true);
      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user' },
        { locale: 'vi' },
      );
    });

    it('reports a user whose locale could not be stored', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 0 });

      await expect(users.updateLocale('missing', 'vi')).resolves.toBe(false);
    });

    it('records when an account last signed in', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });
      const at = new Date('2026-12-14T08:00:00.000Z');

      await expect(users.touchLastLogin('user', at)).resolves.toBe(true);
      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user' },
        { lastLoginAt: at },
      );
    });

    it('defaults the last login time to now', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-14T09:00:00.000Z'));

      try {
        await users.touchLastLogin('user');
        expect(repository.update).toHaveBeenCalledWith(
          { id: 'user' },
          { lastLoginAt: new Date('2026-12-14T09:00:00.000Z') },
        );
      } finally {
        vi.useRealTimers();
      }
    });

    it('disables an account while keeping the row', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });
      const at = new Date('2026-12-14T10:00:00.000Z');

      await expect(users.disable('user', at)).resolves.toBe(true);
      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user' },
        { disabledAt: at },
      );
    });

    it('reports a user that disappeared before being disabled', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 0 });

      await expect(users.disable('missing')).resolves.toBe(false);
    });

    it('asks whether an account carries a disable time', async () => {
      const { users, repository } = createRepository();
      repository.exists.mockResolvedValue(true);

      await expect(users.isDisabled('user')).resolves.toBe(true);
      expect(repository.exists).toHaveBeenCalledWith({
        where: { id: 'user', disabledAt: expect.anything() },
      });
    });

    it('reports an account that is not disabled', async () => {
      const { users, repository } = createRepository();
      repository.exists.mockResolvedValue(false);

      await expect(users.isDisabled('user')).resolves.toBe(false);
    });

    it('replaces the roles of a user', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });

      await expect(users.updateRoles('user', ['staff', 'admin'])).resolves.toBe(
        true,
      );
      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user' },
        { roles: ['staff', 'admin'] },
      );
    });

    it('reports a user whose roles could not be replaced', async () => {
      const { users, repository } = createRepository();
      repository.update.mockResolvedValue({ affected: 0 });

      await expect(users.updateRoles('missing', ['staff'])).resolves.toBe(
        false,
      );
    });

    it('soft-deletes an account and strips the personal data', async () => {
      const { users, repository, identities } = createRepository();
      repository.update.mockResolvedValue({ affected: 1 });
      const at = new Date('2026-12-14T10:00:00.000Z');

      await expect(users.deleteAccount('user', at)).resolves.toBe(true);

      expect(repository.update).toHaveBeenCalledWith(
        { id: 'user', deletedAt: expect.anything() },
        {
          email: 'deleted-user@invalid',
          passwordHash: null,
          emailVerified: false,
          emailVerifiedAt: null,
          roles: [],
          locale: null,
          lastLoginAt: null,
          disabledAt: at,
          deletedAt: at,
        },
      );
      expect(identities.delete).toHaveBeenCalledWith({ userId: 'user' });
    });

    it('does not unlink identities of an account already deleted', async () => {
      const { users, repository, identities } = createRepository();
      repository.update.mockResolvedValue({ affected: 0 });

      await expect(users.deleteAccount('user')).resolves.toBe(false);
      expect(identities.delete).not.toHaveBeenCalled();
    });
  });

  describe('identities', () => {
    it('finds the account an external identity is linked to', async () => {
      const { users, repository, identities } = createRepository();
      identities.findOneBy.mockResolvedValue({
        provider: 'google',
        subject: '1098',
        userId: 'user',
      });
      repository.findOneBy.mockResolvedValue(row());

      await expect(
        users.findByIdentity('google', '1098'),
      ).resolves.toMatchObject({ id: 'user' });
      expect(identities.findOneBy).toHaveBeenCalledWith({
        provider: 'google',
        subject: '1098',
      });
      expect(repository.findOneBy).toHaveBeenCalledWith({ id: 'user' });
    });

    it('reports an identity nobody linked, without reading a user', async () => {
      const { users, repository } = createRepository();

      await expect(
        users.findByIdentity('google', 'missing'),
      ).resolves.toBeUndefined();
      expect(repository.findOneBy).not.toHaveBeenCalled();
    });

    it('links an identity, keeping the first owner of the pair', async () => {
      const { users, repository, identities } = createRepository();
      identities.findOneBy.mockResolvedValue({
        provider: 'google',
        subject: '1098',
        userId: 'user',
      });
      repository.findOneBy.mockResolvedValue(row());

      await expect(
        users.linkIdentity('user', 'google', '1098'),
      ).resolves.toMatchObject({ id: 'user' });
      expect(identities.upsert).toHaveBeenCalledWith(
        { provider: 'google', subject: '1098', userId: 'user' },
        ['provider', 'subject'],
      );
    });

    it('reports an account that disappeared before the link was read', async () => {
      const { users, identities } = createRepository();
      identities.findOneBy.mockResolvedValue({
        provider: 'google',
        subject: '1098',
        userId: 'gone',
      });

      await expect(
        users.linkIdentity('gone', 'google', '1098'),
      ).resolves.toBeUndefined();
    });
  });
});
