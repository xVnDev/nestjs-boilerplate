/**
 * @file Per-account rate-limit guard.
 *
 * Resolves the authenticated or attempted account into a hashed key and
 * calls `ACCOUNT_RATE_LIMIT.consume`. Returns 429 with a `Retry-After`
 * header when the per-account budget is exceeded. Composes with the global
 * per-IP `ThrottlerGuard` (P03-11): each dimension trips independently.
 */

import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  ACCOUNT_RATE_LIMIT,
  type AccountRateLimitPort,
} from '../../domain/ports/account-rate-limit.port.js';

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

@Injectable()
export class AccountRateLimitGuard implements CanActivate {
  public constructor(
    @Inject(ACCOUNT_RATE_LIMIT)
    private readonly limiter: AccountRateLimitPort,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const key = this.resolveAccountKey(request ?? {});
    // No resolvable account: nothing to rate-limit on this dimension.
    if (key === null) return true;

    const { allowed, retryAfter } = await this.limiter.consume(key);
    if (!allowed) {
      const retry = Math.max(1, Math.ceil(retryAfter));
      const response = context.switchToHttp().getResponse();
      if (typeof response?.setHeader === 'function') {
        response.setHeader('Retry-After', String(retry));
      } else if (typeof response?.header === 'function') {
        response.header('Retry-After', String(retry));
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too Many Requests',
          retryAfter: retry,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  /** Resolves + hashes the account; never returns raw email/user id. */
  private resolveAccountKey(request: {
    user?: Record<string, unknown>;
    body?: Record<string, unknown>;
  }): string | null {
    const user = request.user ?? {};
    const body = request.body ?? {};
    const raw =
      readString(user.userId) ??
      readString(user.id) ??
      readString(user.sub) ??
      readString(body.userId) ??
      readString(body.email) ??
      readString(body.username) ??
      readString(body.account) ??
      readString(body.sub) ??
      readString(body.identifier) ??
      readString(body.key);
    if (raw === null) return null;
    // Hashed account key; raw email / id is never used as a storage key.
    return createHash('sha256').update(raw.toLowerCase()).digest('hex');
  }
}
