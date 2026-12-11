import { ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { QueryFailedError } from 'typeorm';
import type { User } from '../../users/users.types.js';
import { UsersRepository } from '../../users/users.repository.js';

/** PostgreSQL's SQLSTATE for a unique-constraint violation. */
const UNIQUE_VIOLATION = '23505';

const isDuplicateEmail = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string } | undefined)?.code ===
    UNIQUE_VIOLATION;

/**
 * Signing up and signing in with an email address and a password.
 *
 * `verify()` always runs one hash check, with a dummy hash when the address
 * has no account, so a wrong address and a wrong password take the same time.
 * A hash stored with weaker parameters is upgraded while the plaintext is at
 * hand, on a successful sign-in only.
 */
@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  /** Creates an account. A taken address answers `409`, not `500`. */
  async register(input: { email: string; password: string }): Promise<User> {
    const passwordHash = await this.hasher.hash(input.password);

    try {
      return await this.users.create({ email: input.email, passwordHash });
    } catch (error) {
      if (isDuplicateEmail(error)) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      throw error;
    }
  }

  /**
   * The user whose address and password match, or `undefined`. An unknown
   * address still costs one hash check, so its answer is not faster.
   */
  async verify(email: string, password: string): Promise<User | undefined> {
    const credentials = await this.users.findCredentials(email);
    const matches = await this.hasher.verify(
      password,
      credentials?.passwordHash,
    );

    if (!credentials || !matches) {
      return undefined;
    }

    if (this.hasher.needsRehash(credentials.passwordHash ?? '')) {
      await this.users.updatePasswordHash(
        credentials.id,
        await this.hasher.hash(password),
      );
    }

    return this.users.findById(credentials.id);
  }
}
