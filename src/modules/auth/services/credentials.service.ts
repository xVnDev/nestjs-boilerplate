import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { QueryFailedError } from 'typeorm';
import type { User } from '../../users/users.types.js';
import { UsersRepository } from '../../users/users.repository.js';
import { BreachCheckService } from './breach-check.service.js';
import {
  passwordBreached,
  passwordCheckUnavailable,
  passwordPolicyRejected,
} from './password-rejection.js';
import { PasswordPolicyService } from './password-policy.service.js';

/** PostgreSQL's SQLSTATE for a unique-constraint violation. */
const UNIQUE_VIOLATION = '23505';

const isDuplicateEmail = (error: unknown): boolean =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string } | undefined)?.code ===
    UNIQUE_VIOLATION;

/**
 * Signing up and signing in with an email address and a password.
 *
 * A sign-up runs the password policy before anything is hashed, and the breach
 * lookup on the normalized password the policy returned. A refusal answers
 * `400` (or `503` when a fail-closed breach check could not run) with a stable
 * `errorCode` and one entry per refused field, so a client can point at the
 * password input and translate the key itself. Nothing is written for a
 * refused password.
 *
 * `verify()` normalizes the password the same way, so a password typed as a
 * combining sequence still matches the NFKC form it was stored with. It always
 * runs one hash check, with a dummy hash when the address has no account, so a
 * wrong address and a wrong password take the same time. A hash stored with
 * weaker parameters is upgraded while the plaintext is at hand, on a successful
 * sign-in only.
 *
 * A signed-in password change proves the current password with one hash check,
 * then applies the same policy and breach rules to the new one. The route that
 * calls it ends the account's other sessions once the hash is stored.
 */
@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly policy: PasswordPolicyService,
    private readonly breach: BreachCheckService,
  ) {}

  /** Creates an account. A taken address answers `409`, not `500`. */
  async register(input: {
    email: string;
    password: string;
    locale?: string;
  }): Promise<User> {
    const passwordHash = await this.hasher.hash(
      await this.acceptable(input.password),
    );

    try {
      return await this.users.create({
        email: input.email,
        passwordHash,
        ...(input.locale ? { locale: input.locale } : {}),
      });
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
    const normalized = this.policy.normalize(password);
    const credentials = await this.users.findCredentials(email);
    const matches = await this.hasher.verify(
      normalized,
      credentials?.passwordHash,
    );

    if (!credentials || !matches) {
      return undefined;
    }

    if (this.hasher.needsRehash(credentials.passwordHash ?? '')) {
      await this.users.updatePasswordHash(
        credentials.id,
        await this.hasher.hash(normalized),
      );
    }

    return this.users.findById(credentials.id);
  }

  /**
   * Whether the signed-in account still knows its password.
   *
   * The hash is read by id, so a token issued before an address change still
   * proves the password, and the password is normalized exactly as sign-in
   * does. An account without a password hash, such as one created by an
   * external identity, answers `false`.
   */
  async verifyCurrentPassword(
    userId: string,
    password: string,
  ): Promise<boolean> {
    const credentials = await this.users.findCredentialsById(userId);

    return this.hasher.verify(
      this.policy.normalize(password),
      credentials?.passwordHash,
    );
  }

  /**
   * Sets a new password for a signed-in account.
   *
   * The current password is checked with one hash comparison, exactly like a
   * sign-in, and a wrong one answers `401` without touching the new password
   * or the store. A new password goes through the same policy and breach rules
   * as signing up.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const credentials = await this.users.findCredentialsById(userId);
    const matches = await this.hasher.verify(
      this.policy.normalize(currentPassword),
      credentials?.passwordHash,
    );

    if (!credentials || !matches) {
      throw new UnauthorizedException('Invalid current password');
    }

    await this.users.changePassword(
      userId,
      await this.hasher.hash(await this.acceptable(newPassword)),
    );
  }

  /** The password to hash, or the `400`/`503` that refuses it. */
  private async acceptable(password: string): Promise<string> {
    const checked = this.policy.validate(password);

    if (!checked.ok) {
      throw passwordPolicyRejected(checked.errors);
    }

    const breach = await this.breach.check(checked.password);

    if (breach.status === 'breached') {
      throw passwordBreached(breach.count);
    }

    if (breach.status === 'unavailable') {
      throw passwordCheckUnavailable();
    }

    return checked.password;
  }
}
