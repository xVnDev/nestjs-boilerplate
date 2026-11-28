/**
 * @file JWT auth guard.
 */

import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { TOKEN_ISSUER } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  public constructor(@Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers?: { authorization?: string };
      user?: unknown;
    }>();
    const header = request.headers?.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';

    if (!token) {
      throw new UnauthorizedException();
    }

    try {
      const verified = await this.tokenIssuer.verify(token);
      request.user = {
        userId: verified.userId,
        sub: verified.sub,
        email: typeof verified.email === 'string' ? verified.email : '',
      };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}

