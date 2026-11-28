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
} from '../domain/types/auth.types.js';
import { randomUUID } from 'node:crypto';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import { buildIssuedTokens, defaultHashToken } from './token-utils.js';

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
      sid: session,
    };

    const accessToken = await this.tokenIssuer.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer.issueRefreshToken(payload);

    const tokens = buildIssuedTokens(accessToken, refreshToken);

    /* v8 ignore next 10 */
    if (this.families) {
      const family = new RefreshTokenFamily({
        id: session,
        userId: principal.userId,
        accountId: principal.userId,
        sessionId: session,
        hash: defaultHashToken(refreshToken),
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
