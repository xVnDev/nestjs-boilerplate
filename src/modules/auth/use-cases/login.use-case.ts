/**
 * @file Login use case.
 */

import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  USER_REPOSITORY,
  TOKEN_ISSUER,
  REFRESH_TOKEN_FAMILY_REPOSITORY,
} from '../../shared/ports/tokens.js';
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
import { randomUUID, createHash } from 'node:crypto';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';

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
    @Optional()
    @Inject(REFRESH_TOKEN_FAMILY_REPOSITORY)
    private readonly families?: RefreshTokenFamilyRepository,
  ) {}

  public async execute(principal: AuthenticatedPrincipal): Promise<AuthResult> {
    const user = await this.users.findById(principal.userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedDomainError('Invalid credentials');
    }

    const session = randomUUID();
    const tokenId = randomUUID();

    const payload: TokenPayload = {
      sub: principal.sub.toString(),
      userId: principal.userId,
      email: principal.email,
      roles: [],
      jti: tokenId,
    };

    const accessToken = await this.tokenIssuer.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer.issueRefreshToken(payload);

    const tokens: IssuedTokens = {
      accessToken,
      refreshToken,
      expiresIn: extractExpiresIn(accessToken),
      kid: extractKid(accessToken),
    };

    /* v8 ignore next 10 */
    if (this.families) {
      const family = new RefreshTokenFamily({
        id: session,
        userId: principal.userId,
        accountId: principal.userId,
        sessionId: session,
        hash: createHash('sha256').update(refreshToken).digest('hex'),
      });
      await this.families.save(family);
    }

    return {
      principal,
      session,
      tokens,
      accessToken,
      refreshToken,
      expiresIn: tokens.expiresIn,
      kid: tokens.kid,
    };
  }
}
