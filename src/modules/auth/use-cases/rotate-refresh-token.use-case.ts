/**
 * @file Rotate refresh token use case with reuse detection.
 */

import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  REFRESH_TOKEN_FAMILY_REPOSITORY,
  TOKEN_ISSUER,
} from '../../shared/ports/tokens.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import type {
  TokenIssuer,
  TokenPayload,
} from '../../shared/ports/token-issuer.port.js';
import type { IssuedTokens } from '../../shared/ports/token-issuer.port.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import type { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import { buildIssuedTokens, defaultHashToken } from './token-utils.js';

type RotateInput =
  | string
  | {
      refreshToken?: string;
      token?: string;
      refresh_token?: string;
    };

@Injectable()
export class RotateRefreshTokenUseCase {
  private readonly hashToken: (token: string) => string;

  public constructor(
    @Inject(REFRESH_TOKEN_FAMILY_REPOSITORY)
    private readonly families: RefreshTokenFamilyRepository,
    @Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer,
    @Optional() hashToken?: (token: string) => string,
  ) {
    this.hashToken = hashToken ?? defaultHashToken;
  }

  private extractPresented(input: RotateInput): string {
    if (typeof input === 'string') return input;
    const token = input?.refreshToken ?? input?.token ?? input?.refresh_token;
    if (typeof token !== 'string' || token.length === 0) {
      throw new UnauthorizedDomainError('Invalid refresh token');
    }
    return token;
  }

  public async execute(
    input: RotateInput,
  ): Promise<{ tokens: IssuedTokens; family: RefreshTokenFamily }> {
    const presented = this.extractPresented(input);

    // Validate the presented token and recover its claims.
    let claims: TokenPayload;
    try {
      claims = await this.tokenIssuer.verify(presented);
    } catch {
      throw new UnauthorizedDomainError('Invalid refresh token');
    }

    const presentedHash = this.hashToken(presented);
    const family = await this.families.findByHash(presentedHash);
    if (!family) {
      throw new UnauthorizedDomainError('Invalid refresh token');
    }

    // Reuse detection: a previously used generation revokes the family.
    if (family.detectReuse(presentedHash)) {
      await this.families.save(family);
      // Security event placeholder for P08-10.
      throw new UnauthorizedDomainError('Refresh token reuse detected');
    }

    const payload: TokenPayload = {
      sub: claims.sub,
      userId: claims.userId,
      email: claims.email,
      roles: claims.roles,
      jti: randomUUID(),
      sid: (claims as any).sid,
    };

    const accessToken = await this.tokenIssuer.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer.issueRefreshToken(payload);

    const newHash = this.hashToken(refreshToken);
    family.rotate(newHash);
    await this.families.save(family);

    const tokens = buildIssuedTokens(accessToken, refreshToken);

    return { tokens, family };
  }
}
