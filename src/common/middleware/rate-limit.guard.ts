/**
 * @file Sliding-window rate-limit guard.
 *
 * Uses the shared RATE_LIMIT_STORE port so memory/Redis selection is a token
 * rebind. Derives a key from authenticated account identity when present,
 * otherwise falls back to IP. Rejects with HTTP 429 and Retry-After.
 */

import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { RATE_LIMIT_STORE } from '../../modules/shared/ports/tokens.js';
import type { RateLimitStore } from '../../modules/shared/ports/rate-limit-store.port.js';
import { RATE_LIMIT_CONFIG } from '../config/rate-limit.config.js';
import type { RateLimitConfig } from '../config/rate-limit.config.js';
import { MetricsService } from '../metrics/metrics.service.js';

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
}

function readIp(request: Record<string, unknown>): string {
  const headers = (request.headers ?? {}) as Record<string, unknown>;
  const forwarded = readString(headers['x-forwarded-for']);
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown-ip';
  return (
    readString(request.ip) ??
    readString(
      (request.socket as Record<string, unknown> | undefined)?.remoteAddress,
    ) ??
    'unknown-ip'
  );
}

@Injectable()
export class SlidingWindowRateLimitGuard implements CanActivate {
  public constructor(
    @Inject(RATE_LIMIT_STORE)
    private readonly store: RateLimitStore,
    @Inject(RATE_LIMIT_CONFIG)
    private readonly config: RateLimitConfig,
    @Optional() private readonly metrics?: MetricsService,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const cfg = this.config.slidingWindow;
    if (!cfg.enabled) return true;

    const request = context
      .switchToHttp()
      .getRequest<Record<string, unknown>>();
    const now = Date.now();
    const key = this.resolveKey(request ?? {}, cfg.keyPrefix);
    const count = await this.store.increment(key, cfg.windowMs, now);

    if (count <= cfg.max) return true;

    const retryAfterSeconds = Math.max(1, Math.ceil(cfg.windowMs / 1000));
    const response = context.switchToHttp().getResponse();
    const routePath = this.resolveRoutePath(request ?? {});
    this.metrics?.recordRateLimitRejection(routePath);
    if (typeof response?.setHeader === 'function') {
      response.setHeader('Retry-After', String(retryAfterSeconds));
    } else if (typeof response?.header === 'function') {
      response.header('Retry-After', String(retryAfterSeconds));
    }

    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Too Many Requests',
        retryAfter: retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private resolveKey(request: Record<string, unknown>, prefix: string): string {
    const user = (request.user ?? {}) as Record<string, unknown>;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const account =
      readString(user.userId) ??
      readString(user.id) ??
      readString(user.sub) ??
      readString(body.email) ??
      readString(body.username) ??
      readString(body.account);

    if (account) {
      const digest = createHash('sha256')
        .update(account.toLowerCase())
        .digest('hex');
      return `${prefix}:account:${digest}`;
    }

    return `${prefix}:ip:${readIp(request)}`;
  }

  private resolveRoutePath(request: Record<string, unknown>): string {
    const route = (request.route ?? {}) as Record<string, unknown>;
    const routePath = readString(route.path);
    const baseUrl = readString(request.baseUrl);
    if (routePath) {
      return `${baseUrl ?? ''}${routePath}`;
    }
    const path = readString(request.path);
    return path ?? 'unmatched';
  }
}
