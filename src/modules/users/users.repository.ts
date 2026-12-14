import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import { normalizeEmail } from '../../common/utils/account-email.util.js';
import { UserEntity } from './entities/user.entity.js';
import { UserIdentityEntity } from './entities/user-identity.entity.js';
import type {
  Role,
  User,
  UserCredentials,
  UserPage,
  UsersCursor,
} from './users.types.js';

/** PostgreSQL's SQLSTATE for a unique-constraint violation. */
const UNIQUE_VIOLATION = '23505';

const isDuplicateEmail = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string } | undefined)?.code ===
    UNIQUE_VIOLATION;

/** Removes the password hash from a row before it leaves the module. */
const toUser = (entity: UserEntity): User => ({
  id: entity.id,
  email: entity.email,
  emailVerified: entity.emailVerified,
  emailVerifiedAt: entity.emailVerifiedAt,
  roles: entity.roles,
  // The column stays nullable until a release tightens it after the backfill.
  locale: entity.locale ?? 'en',
  lastLoginAt: entity.lastLoginAt,
  disabledAt: entity.disabledAt,
  createdAt: entity.createdAt,
  updatedAt: entity.updatedAt,
});

/**
 * The users table. Addresses are normalized here, so every write and lookup
 * compares the same form regardless of what a caller typed.
 *
 * A duplicate address makes PostgreSQL refuse the write; the service turns
 * that into a `409`, which also keeps registration from telling an attacker
 * whether an address exists.
 */
@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(UserIdentityEntity)
    private readonly identities: Repository<UserIdentityEntity>,
  ) {}

  async create(input: {
    email: string;
    passwordHash: string | null;
    emailVerified?: boolean;
    roles?: Role[];
    locale?: string;
  }): Promise<User> {
    const emailVerified = input.emailVerified ?? false;
    const entity = this.users.create({
      email: normalizeEmail(input.email),
      passwordHash: input.passwordHash,
      emailVerified,
      emailVerifiedAt: emailVerified ? new Date() : null,
      roles: input.roles ?? ['customer'],
      locale: input.locale ?? 'en',
    });

    return toUser(await this.users.save(entity));
  }

  async findById(id: string): Promise<User | undefined> {
    return this.findOne({ id });
  }

  /**
   * One page of accounts, oldest first. The cursor names the last account of
   * the page before, so the query reads from there and never skips a row that
   * shares a creation time with it.
   */
  async list(query: {
    limit: number;
    cursor?: UsersCursor;
  }): Promise<UserPage> {
    const builder = this.users
      .createQueryBuilder('user')
      .orderBy('user.createdAt', 'ASC')
      .addOrderBy('user.id', 'ASC')
      // One extra row tells whether another page follows.
      .take(query.limit + 1);

    if (query.cursor) {
      builder.where('(user.createdAt, user.id) > (:createdAt, :id)', {
        createdAt: query.cursor.createdAt,
        id: query.cursor.id,
      });
    }

    const entities = await builder.getMany();
    const page = entities.slice(0, query.limit);
    const last = page[page.length - 1];

    return {
      users: page.map(toUser),
      nextCursor:
        entities.length > query.limit && last
          ? { createdAt: last.createdAt, id: last.id }
          : null,
    };
  }

  async findByEmail(email: string): Promise<User | undefined> {
    return this.findOne({ email: normalizeEmail(email) });
  }

  /** The account an external identity is linked to, if any. */
  async findByIdentity(
    provider: string,
    subject: string,
  ): Promise<User | undefined> {
    const identity = await this.identities.findOneBy({ provider, subject });

    return identity ? this.findById(identity.userId) : undefined;
  }

  /**
   * Links an external identity to an account. The (provider, subject) pair is
   * the primary key, so a second link of the same identity keeps its first
   * owner instead of moving it.
   */
  async linkIdentity(
    id: string,
    provider: string,
    subject: string,
  ): Promise<User | undefined> {
    await this.identities.upsert({ provider, subject, userId: id }, [
      'provider',
      'subject',
    ]);

    return this.findByIdentity(provider, subject);
  }

  async findCredentials(email: string): Promise<UserCredentials | undefined> {
    return this.credentials('user.email = :email', {
      email: normalizeEmail(email),
    });
  }

  /** The stored hash behind a signed-in account, for a password change. */
  async findCredentialsById(id: string): Promise<UserCredentials | undefined> {
    return this.credentials('user.id = :id', { id });
  }

  /** Rehashes the same password, keeping `password_changed_at` as it was. */
  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.users.update({ id }, { passwordHash });
  }

  /** Stores a new password and marks when it changed. */
  async changePassword(id: string, passwordHash: string): Promise<void> {
    await this.users.update(
      { id },
      { passwordHash, passwordChangedAt: new Date() },
    );
  }

  /**
   * A changed address is unverified until the new one proves itself.
   *
   * `false` means the address belongs to another account, which the route
   * answers with a generic `409` so it cannot tell which addresses exist.
   */
  async updateEmail(id: string, email: string): Promise<boolean> {
    try {
      const result = await this.users.update(
        { id },
        {
          email: normalizeEmail(email),
          emailVerified: false,
          emailVerifiedAt: null,
        },
      );

      return (result.affected ?? 0) > 0;
    } catch (error) {
      if (isDuplicateEmail(error)) {
        return false;
      }

      throw error;
    }
  }

  /**
   * One conditional update, so a link works only while the account still
   * holds the address it was sent to. The time records when it passed.
   */
  async markEmailVerified(id: string, email: string): Promise<boolean> {
    const result = await this.users.update(
      { id, email: normalizeEmail(email) },
      { emailVerified: true, emailVerifiedAt: new Date() },
    );

    return (result.affected ?? 0) > 0;
  }

  /** Stores the language an account reads. */
  async updateLocale(id: string, locale: string): Promise<boolean> {
    const result = await this.users.update({ id }, { locale });

    return (result.affected ?? 0) > 0;
  }

  /** Records when the account last proved its password. */
  async touchLastLogin(id: string, at = new Date()): Promise<boolean> {
    const result = await this.users.update({ id }, { lastLoginAt: at });

    return (result.affected ?? 0) > 0;
  }

  /** Disables an account while keeping its row and audit trail. */
  async disable(id: string, at = new Date()): Promise<boolean> {
    const result = await this.users.update({ id }, { disabledAt: at });

    return (result.affected ?? 0) > 0;
  }

  /** True while the account's row carries a disable time. */
  async isDisabled(id: string): Promise<boolean> {
    return this.users.exists({
      where: { id, disabledAt: Not(IsNull()) },
    });
  }

  /** Resolves `false` when the user is gone, so a route can answer 404. */
  async updateRoles(id: string, roles: Role[]): Promise<boolean> {
    const result = await this.users.update({ id }, { roles });

    return (result.affected ?? 0) > 0;
  }

  /**
   * Deletes an account softly and strips the personal data nothing needs
   * afterwards: the address becomes a tombstone, the hash, roles and locale
   * go, and the row keeps its id and timestamps so the audit trail still
   * points somewhere. External identities are unlinked, so signing in with
   * one again starts a new account instead of reviving this row.
   *
   * `false` means the account was already deleted, so a retry does not look
   * like a fresh deletion.
   */
  async deleteAccount(id: string, at = new Date()): Promise<boolean> {
    const result = await this.users.update(
      { id, deletedAt: IsNull() },
      {
        email: `deleted-${id}@invalid`,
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

    if ((result.affected ?? 0) === 0) {
      return false;
    }

    await this.identities.delete({ userId: id });

    return true;
  }

  private async findOne(
    where: { id: string } | { email: string },
  ): Promise<User | undefined> {
    const entity = await this.users.findOneBy(where);

    return entity ? toUser(entity) : undefined;
  }

  /** Reads a row with its hash, matched by the address or the id. */
  private async credentials(
    where: string,
    parameters: Record<string, string>,
  ): Promise<UserCredentials | undefined> {
    const entity = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where(where, parameters)
      .getOne();

    return entity
      ? {
          id: entity.id,
          email: entity.email,
          passwordHash: entity.passwordHash,
        }
      : undefined;
  }
}
