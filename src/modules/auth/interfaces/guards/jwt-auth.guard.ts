/**
 * @file JWT auth guard.
 */

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Inject, Optional } from '@nestjs/common';
import { TOKEN_ISSUER, TOKEN_BLACKLIST } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import type { TokenBlacklist } from '../../../shared/ports/token-blacklist.port.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  public constructor(
    @Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer,
    @Optional()
    @Inject(TOKEN_BLACKLIST)
    private readonly blacklist?: TokenBlacklist,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const header = request.headers?.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';

    if (!token) {
      throw new UnauthorizedException();
    }

    try {
      const verified = await this.tokenIssuer.verify(token);
      const key =
        typeof verified.jti === 'string' && verified.jti.length > 0
          ? verified.jti
          : token;
      if (this.blacklist && (await this.blacklist.has(key))) {
        throw new UnauthorizedException();
      }
      const rawRoles = (verified as any).roles;
      const roles = Array.isArray(rawRoles)
        ? rawRoles
        : typeof rawRoles === 'string'
          ? [rawRoles]
          : [];
      request.user = {
        userId: verified.userId,
        sub: verified.sub,
        email: typeof verified.email === 'string' ? verified.email : '',
        roles,
        sessionId:
          typeof (verified as any).sid === 'string'
            ? (verified as any).sid
            : typeof (verified as any).sessionId === 'string'
              ? (verified as any).sessionId
              : undefined,
        did:
          typeof (verified as any).did === 'string'
            ? (verified as any).did
            : undefined,
      };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
