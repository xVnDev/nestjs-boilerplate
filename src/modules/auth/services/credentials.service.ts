import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { QueryFailedError } from 'typeorm';
import type { User } from '../../users/users.types.js';
import { UsersRepository } from '../../users/users.repository.js';
import { BreachCheckService } from './breach-check.service.js';
import {
  PasswordPolicyService,
  type PasswordPolicyError,
} from './password-policy.service.js';

/** PostgreSQL's SQLSTATE for a unique-constraint violation. */
const UNIQUE_VIOLATION = '23505';

/** One refused field, shaped for the `400` body. */
interface PasswordViolation {
  field: 'password';
  /** The i18n key the message is translated from in Phase 2. */
  code: string;
  params?: Record<string, number>;
}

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
  async register(input: { email: string; password: string }): Promise<User> {
    const checked = this.policy.validate(input.password);

    if (!checked.ok) {
      throw this.rejected(checked.errors);
    }

    const breach = await this.breach.check(checked.password);

    if (breach.status === 'breached') {
      throw this.breached(breach.count);
    }

    if (breach.status === 'unavailable') {
      throw this.checkUnavailable();
    }

    const passwordHash = await this.hasher.hash(checked.password);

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

  private rejected(errors: PasswordPolicyError[]): BadRequestException {
    return new BadRequestException({
      statusCode: 400,
      errorCode: 'password_policy_violation',
      message: 'The password does not meet the policy',
      errors: errors.map(({ code, params }): PasswordViolation => ({
        field: 'password',
        code,
        params,
      })),
    });
  }

  private breached(count: number): BadRequestException {
    return new BadRequestException({
      statusCode: 400,
      errorCode: 'password_breached',
      message: 'This password appears in a public breach',
      errors: [
        {
          field: 'password',
          code: 'auth.password.breached',
          params: { count },
        },
      ],
    });
  }

  private checkUnavailable(): ServiceUnavailableException {
    return new ServiceUnavailableException({
      statusCode: 503,
      errorCode: 'password_check_unavailable',
      message: 'The password could not be checked, try again later',
      errors: [{ field: 'password', code: 'auth.password.checkUnavailable' }],
    });
  }
}
