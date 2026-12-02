/**
 * @file JWT Passport strategy.
 */

import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy as JwtStrategyBase } from 'passport-jwt';
import { TOKEN_ISSUER } from '../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../shared/ports/token-issuer.port.js';
import { KeyRegistryAdapter } from '../adapters/key-registry.adapter.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(JwtStrategyBase, 'jwt') {
  private readonly tokenIssuer: TokenIssuer;
  private readonly registry?: KeyRegistryAdapter;

  public constructor(
    @Inject(TOKEN_ISSUER) tokenIssuer: TokenIssuer,
    @Inject(KeyRegistryAdapter) registry?: KeyRegistryAdapter,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      passReqToCallback: true,
      algorithms: ['RS256'],
      issuer: 'nestjs-ddd',
      audience: 'nestjs-ddd',
      secretOrKeyProvider: (
        _request: unknown,
        _token: string,
        done: (err: Error | null, secretOrKey?: string | Buffer) => void,
      ) => {
        try {
          done(
            null,
            registry
              ? (registry
                  .getPublicKey()
                  .export({ type: 'spki', format: 'pem' }) as string)
              : 'nestjs-ddd-jwt',
          );
        } catch (error) {
          done(error as Error | null);
        }
      },
    });
    this.tokenIssuer = tokenIssuer;
    this.registry = registry;
  }

  public async validate(...args: unknown[]): Promise<AuthenticatedPrincipal> {
    let token: string | undefined;
    for (const arg of args) {
      if (typeof arg === 'string') {
        token = arg;
        break;
      }
      if (arg && typeof arg === 'object') {
        const candidate = arg as Record<string, unknown>;
        if (typeof candidate.token === 'string') {
          token = candidate.token;
          break;
        }
        if (typeof candidate.accessToken === 'string') {
          token = candidate.accessToken;
          break;
        }
      }
    }

    if (token) {
      try {
        const verified = await this.tokenIssuer.verify(token);
        const rawRoles = (verified as any).roles;
        const roles = Array.isArray(rawRoles)
          ? rawRoles
          : typeof rawRoles === 'string'
            ? [rawRoles]
            : undefined;
        return {
          userId: verified.userId,
          sub: verified.sub as any,
          email: typeof verified.email === 'string' ? verified.email : '',
          roles,
          did:
            typeof (verified as { did?: unknown }).did === 'string'
              ? ((verified as { did?: string }).did as string)
              : undefined,
        };
      } catch {
        throw new UnauthorizedException();
      }
    }

    const last = args[args.length - 1];
    if (last && typeof last === 'object') {
      const payload = last as Record<string, unknown>;
      if (
        typeof payload.userId === 'string' &&
        typeof payload.sub === 'string'
      ) {
        const rawRoles2 = (payload as any).roles;
        const roles2 = Array.isArray(rawRoles2)
          ? rawRoles2
          : typeof rawRoles2 === 'string'
            ? [rawRoles2]
            : undefined;
        return {
          userId: payload.userId,
          sub: payload.sub as any,
          email: typeof payload.email === 'string' ? payload.email : '',
          roles: roles2,
          did: typeof payload.did === 'string' ? payload.did : undefined,
        };
      }
    }

    throw new UnauthorizedException();
  }
}
