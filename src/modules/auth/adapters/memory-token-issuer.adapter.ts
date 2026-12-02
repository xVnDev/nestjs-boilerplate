/**
 * @file In-memory token issuer adapter.
 */

import { createHmac, randomBytes } from 'node:crypto';
import type { AuthConfig } from '../../../common/config/auth.config.js';
import type {
  TokenIssuer,
  TokenPayload,
} from '../../shared/ports/token-issuer.port.js';

type MemoryConfig = Partial<AuthConfig> & {
  kid?: string;
  accessTtl?: string;
  refreshTtl?: string;
  /** Optional HMAC secret (Buffer or string). Defaults to a fresh CSPRNG value. */
  secret?: string | Buffer;
};

export function ttlToMs(ttl: string): number {
  const match = /^(\d+)(ms|s|m|h|d)?$/.exec(ttl.trim());
  if (!match) return 15 * 60 * 1000;
  const value = Number(match[1]);
  const unit = match[2] ?? 's';
  switch (unit) {
    case 'ms':
      return value;
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    /* v8 ignore next */
    default:
      return value * 1000;
  }
}

export class MemoryTokenIssuerAdapter implements TokenIssuer {
  private readonly kid: string;
  private readonly accessTtl: string;
  private readonly refreshTtl: string;
  private readonly secret: Buffer;

  public constructor(config?: MemoryConfig) {
    this.kid = config?.kid || 'memory-kid';
    this.accessTtl = config?.accessTtl || '15m';
    this.refreshTtl = config?.refreshTtl || '7d';
    const provided = config?.secret;
    this.secret =
      provided instanceof Buffer
        ? provided
        : typeof provided === 'string'
          ? Buffer.from(provided, 'utf8')
          : randomBytes(32);
  }

  public async issueAccessToken(payload: TokenPayload): Promise<string> {
    return this.issue(payload, this.accessTtl);
  }

  public async issueRefreshToken(payload: TokenPayload): Promise<string> {
    return this.issue(payload, this.refreshTtl);
  }

  public async verify(token: string): Promise<TokenPayload> {
    const buffer = Buffer.from(token, 'base64url');
    if (buffer.toString('base64url') !== token) {
      throw new Error('Invalid token');
    }

    let parsed: {
      kid?: string;
      payload?: TokenPayload;
      exp?: number;
      iat?: number;
      sig?: string;
    };
    try {
      parsed = JSON.parse(buffer.toString('utf8'));
    } catch {
      throw new Error('Invalid token');
    }

    if (!parsed.kid || !parsed.payload || !parsed.exp || !parsed.sig) {
      throw new Error('Invalid token');
    }
    if (parsed.kid !== this.kid) {
      throw new Error('Unknown kid');
    }
    if (Date.now() > parsed.exp) {
      throw new Error('Token expired');
    }

    const expected = this.sign(parsed.kid, parsed.payload, parsed.exp);
    if (expected !== parsed.sig) {
      throw new Error('Invalid token');
    }

    return parsed.payload;
  }

  private issue(payload: TokenPayload, ttl: string): string {
    const iat = Date.now();
    const exp = iat + ttlToMs(ttl);
    // No token-format rewrite; `did` device-id claim passes through when set.
    const claims: Record<string, unknown> = { ...payload };
    if (typeof payload.did === 'string' && payload.did.length > 0) {
      claims.did = payload.did;
    }
    const sig = this.sign(this.kid, claims as TokenPayload, exp);
    const token = Buffer.from(
      JSON.stringify({ kid: this.kid, payload: claims, exp, iat, sig }),
    ).toString('base64url');
    return token;
  }

  private sign(kid: string, payload: TokenPayload, exp: number): string {
    return createHmac('sha256', this.secret)
      .update(JSON.stringify({ kid, payload, exp }))
      .digest('base64url');
  }
}
