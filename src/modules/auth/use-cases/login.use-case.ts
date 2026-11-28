/**
 * @file Login use case.
 */

import { Inject, Injectable } from '@nestjs/common';
import { USER_REPOSITORY, TOKEN_ISSUER } from '../../shared/ports/tokens.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type {
  TokenIssuer,
  TokenPayload,
} from '../../shared/ports/token-issuer.port.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import type {
  AuthenticatedPrincipal,
  AuthResult,
  IssuedTokens,
} from '../domain/types/auth.types.js';
import { randomUUID } from 'node:crypto';

/* v8 ignore next 9 */
function extractKid(token: string): string {
  try {
    if (token.includes('.')) {
      return (
        JSON.parse(
          Buffer.from(token.split('.')[0], 'base64url').toString('utf8'),
        ).kid ?? ''
      );
    }
    return (
      JSON.parse(Buffer.from(token, 'base64url').toString('utf8')).kid ?? ''
    );
  } catch {
    return '';
  }
}

function extractExpiresIn(token: string): number {
  try {
    if (token.includes('.')) {
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
      );
      if (typeof payload.exp === 'number' && typeof payload.iat === 'number') {
        return payload.exp - payload.iat;
      }
      if (typeof payload.exp === 'number') {
        return Math.max(0, payload.exp - Math.floor(Date.now() / 1000));
      }
    } else {
      const parsed = JSON.parse(
        Buffer.from(token, 'base64url').toString('utf8'),
      );
      if (typeof parsed.exp === 'number' && typeof parsed.iat === 'number') {
        return Math.floor((parsed.exp - parsed.iat) / 1000);
      }
    }
  } catch {
    return 0;
  }
  return 0;
}

@Injectable()
export class LoginUseCase {
  public constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer,
  ) {}

  public async execute(principal: AuthenticatedPrincipal): Promise<AuthResult> {
    const user = await this.users.findById(principal.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedDomainError('Invalid credentials');
    }

    const payload: TokenPayload = {
      sub: principal.sub.toString(),
      userId: principal.userId,
      email: principal.email,
      roles: [],
    };

    const accessToken = await this.tokenIssuer.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer.issueRefreshToken(payload);

    const tokens: IssuedTokens = {
      accessToken,
      refreshToken,
      expiresIn: extractExpiresIn(accessToken),
      kid: extractKid(accessToken),
    };

    return {
      principal,
      session: randomUUID(),
      tokens,
      accessToken,
      refreshToken,
      expiresIn: tokens.expiresIn,
      kid: tokens.kid,
    };
  }
}
