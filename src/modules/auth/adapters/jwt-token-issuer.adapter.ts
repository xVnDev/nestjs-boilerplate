/**
 * @file RS256 JWT token issuer adapter.
 */

import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as jwt from 'jsonwebtoken';
import type { AuthConfig } from '../../../common/config/auth.config.js';
import { KeyRegistryAdapter } from './key-registry.adapter.js';
import type {
  TokenIssuer,
  TokenPayload,
} from '../../shared/ports/token-issuer.port.js';

type JwtConfig = Partial<AuthConfig> & {
  issuer?: string;
  audience?: string;
  accessTtl?: string;
  refreshTtl?: string;
};

@Injectable()
export class JwtTokenIssuerAdapter implements TokenIssuer {
  private readonly issuer: string;
  private readonly audience: string;
  private readonly accessTtl: string;
  private readonly refreshTtl: string;

  public constructor(
    private readonly registry: KeyRegistryAdapter,
    config?: JwtConfig,
  ) {
    this.issuer = config?.issuer ?? 'nestjs-ddd';
    this.audience = config?.audience ?? 'nestjs-ddd';
    this.accessTtl = config?.accessTtl ?? '15m';
    this.refreshTtl = config?.refreshTtl ?? '7d';
  }

  public async issueAccessToken(payload: TokenPayload): Promise<string> {
    return this.sign(payload, this.accessTtl);
  }

  public async issueRefreshToken(payload: TokenPayload): Promise<string> {
    return this.sign(payload, this.refreshTtl);
  }

  public async verify(token: string): Promise<TokenPayload> {
    const decoded = jwt.decode(token, { complete: true }) as {
      header?: { kid?: string; alg?: string };
    } | null;
    if (!decoded?.header?.kid || decoded.header.alg !== 'RS256') {
      throw new Error('Invalid token');
    }

    const publicKey = this.registry.getPublicKey(decoded.header.kid);
    const verifier = new JwtService({
      publicKey,
      verifyOptions: {
        algorithms: ['RS256'],
        issuer: this.issuer,
        audience: this.audience,
      },
    });

    const verified = verifier.verify(token) as TokenPayload;
    if (verified.iss !== this.issuer || verified.aud !== this.audience) {
      /* v8 ignore next */
      throw new Error('Invalid token');
    }
    return verified;
  }

  private sign(payload: TokenPayload, expiresIn: string): string {
    const kid = this.registry.getCurrentKid();
    const signer = new JwtService({
      privateKey: this.registry.getSigningKey(),
      signOptions: {
        algorithm: 'RS256',
        issuer: this.issuer,
        audience: this.audience,
        expiresIn: expiresIn as any,
        keyid: kid,
      },
    });
    // Claims pass through unchanged (no token-format rewrite); a `did`
    // device-id claim, when present, is embedded in access + refresh tokens.
    const claims: Record<string, unknown> = { ...payload };
    if (typeof payload.did === 'string' && payload.did.length > 0) {
      claims.did = payload.did;
    }
    return signer.sign(claims, { keyid: kid });
  }
}
