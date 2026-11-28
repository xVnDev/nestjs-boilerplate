/**
 * @file Rotate refresh token use case with reuse detection.
 */

import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { REFRESH_TOKEN_FAMILY_REPOSITORY, TOKEN_ISSUER } from '../../shared/ports/tokens.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import type { TokenIssuer, TokenPayload } from '../../shared/ports/token-issuer.port.js';
import type { IssuedTokens } from '../../shared/ports/token-issuer.port.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import type { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';

type RotateInput =
  | string
  | {
      refreshToken?: string;
      token?: string;
      refresh_token?: string;
    };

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

function defaultHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class RotateRefreshTokenUseCase {
  private readonly hashToken: (token: string) => string;

  public constructor(
    @Inject(REFRESH_TOKEN_FAMILY_REPOSITORY)
    private readonly families: RefreshTokenFamilyRepository,
    @Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer,
    @Optional() hashToken?: (token: string) => string,
  ) {
    this.hashToken = hashToken ?? defaultHash;
  }

  private extractPresented(input: RotateInput): string {
    if (typeof input === 'string') return input;
    const token =
      input?.refreshToken ?? input?.token ?? input?.refresh_token;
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
    };

    const accessToken = await this.tokenIssuer.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer.issueRefreshToken(payload);

    const newHash = this.hashToken(refreshToken);
    family.rotate(newHash);
    await this.families.save(family);

    const tokens: IssuedTokens = {
      accessToken,
      refreshToken,
      expiresIn: extractExpiresIn(accessToken),
      kid: extractKid(accessToken),
    };

    return { tokens, family };
  }
}
