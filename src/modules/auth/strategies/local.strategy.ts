/**
 * @file Thin Passport local strategy.
 */

import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy as LocalStrategyBase } from 'passport-local';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../../shared/ports/tokens.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';
import { CredentialVerifier } from '../../security/domain/credential-verifier.js';

/**
 * Local username/password strategy. All rules are delegated to ports.
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(LocalStrategyBase) {
  private readonly verifier: CredentialVerifier;

  public constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) hasherOrVerifier?: PasswordHasher | CredentialVerifier,
  ) {
    super({ usernameField: 'email', passwordField: 'password' });
    if (hasherOrVerifier instanceof CredentialVerifier) {
      this.verifier = hasherOrVerifier;
    } else if (
      hasherOrVerifier &&
      typeof (hasherOrVerifier as PasswordHasher).verify === 'function' &&
      typeof (hasherOrVerifier as PasswordHasher).hash === 'function'
    ) {
      this.verifier = new CredentialVerifier(hasherOrVerifier as PasswordHasher);
    } else if (hasherOrVerifier) {
      this.verifier = hasherOrVerifier as unknown as CredentialVerifier;
    } else {
      this.verifier = new CredentialVerifier({
        hasher: {
          verify: async () => false,
          hash: async () => '',
          needsRehash: () => false,
        },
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

    const user = await this.users.findByEmail(email);
    if (!user || !user.passwordHash) {
      await this.verifier.verify(password, null);
      throw new UnauthorizedException();
    }

    const valid = await this.verifier.verify(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException();
    }

    return {
      userId: user.id,
      sub: user.sub,
      email: user.email,
      emailVerified: (user as any).emailVerified,
      verified: (user as any).emailVerified,
    };
  }
}