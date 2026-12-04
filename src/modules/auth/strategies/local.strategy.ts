/**
 * @file Thin Passport local strategy.
 */

import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy as LocalStrategyBase } from 'passport-local';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../../shared/ports/tokens.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';
import { CredentialVerifier } from '../../security/domain/credential-verifier.js';
import type { LockoutStorePort } from '../../security/domain/ports/lockout-store.port.js';
import { LOCKOUT_STORE } from '../../security/domain/ports/lockout-store.port.js';
import { LockoutPolicy } from '../../security/domain/lockout-policy.js';
import {
  lockoutKeyFor,
  readLockoutState,
  registerLockoutFailure,
  resetLockout,
} from '../../security/application/lockout-state.js';
import {
  LOCKOUT_CONFIG,
  type LockoutConfig,
} from '../../../common/config/lockout.config.js';

/**
 * Local username/password strategy. All rules are delegated to ports.
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(LocalStrategyBase) {
  private readonly verifier: CredentialVerifier;
  private readonly lockoutPolicy: LockoutPolicy;

  public constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER)
    hasherOrVerifier?: PasswordHasher | CredentialVerifier,
    @Optional()
    @Inject(LOCKOUT_STORE)
    private readonly store?: LockoutStorePort,
    @Optional()
    @Inject(LOCKOUT_CONFIG)
    lockoutCfg?: LockoutConfig,
  ) {
    super({ usernameField: 'email', passwordField: 'password' });
    this.lockoutPolicy = new LockoutPolicy(lockoutCfg);
    if (hasherOrVerifier instanceof CredentialVerifier) {
      this.verifier = hasherOrVerifier;
    } else if (
      hasherOrVerifier &&
      typeof (hasherOrVerifier as PasswordHasher).verify === 'function' &&
      typeof (hasherOrVerifier as PasswordHasher).hash === 'function'
    ) {
      this.verifier = new CredentialVerifier(
        hasherOrVerifier as PasswordHasher,
      );
    } else if (hasherOrVerifier) {
      this.verifier = hasherOrVerifier as unknown as CredentialVerifier;
    } else {
      this.verifier = new CredentialVerifier({
        hasher: {
          verify: async () => false,
        } as any,
      } as any);
    }
  }

  public async validate(
    email: string,
    password: string,
  ): Promise<AuthenticatedPrincipal> {
    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      email.trim().length === 0 ||
      password.length === 0
    ) {
      throw new BadRequestException();
    }

    const normalizedEmail = email.trim().toLowerCase();
    const now = Date.now();

    if (this.store) {
      const locked = await this.store.isLocked(normalizedEmail, now);
      if (locked) {
        throw new UnauthorizedException();
      }
    }

    const user = await this.users.findByEmail(normalizedEmail);
    const lockoutKey = lockoutKeyFor(user, normalizedEmail);
    if (this.store && user) {
      const decision = this.lockoutPolicy.evaluate(readLockoutState(user), now);
      if (decision.locked) {
        throw new UnauthorizedException();
      }
    }

    if (!user || !user.passwordHash) {
      await this.verifier.verify(password, null);
      if (this.store) {
        if (user) {
          /* v8 ignore start */
          await registerLockoutFailure(
            user,
            this.store,
            this.lockoutPolicy,
            lockoutKey,
            now,
          );
          await this.users.save(user as any);
          /* v8 ignore stop */
        } else {
          await this.store.recordFailure(lockoutKey, now);
        }
      }
      await this.performDummyVerification(password);
      throw new UnauthorizedException();
    }

    const valid = await this.verifier.verify(password, user.passwordHash);
    if (!valid) {
      if (this.store) {
        await registerLockoutFailure(
          user,
          this.store,
          this.lockoutPolicy,
          lockoutKey,
          now,
        );
        await this.users.save(user as any);
      }
      throw new UnauthorizedException();
    }

    if (this.store) {
      if (await resetLockout(user, this.store, lockoutKey)) {
        await this.users.save(user as any);
      }
    }

    return {
      userId: user.id,
      sub: user.sub,
      email: user.email,
      emailVerified: (user as any).emailVerified,
      verified: (user as any).emailVerified,
    };
  }

  private async performDummyVerification(_password: string): Promise<void> {
    void _password;
  }
}
