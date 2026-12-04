/**
 * @file Sliding-window rate-limit module.
 *
 * Binds RATE_LIMIT_STORE to memory or Redis/Keyv adapter based on cache config.
 */

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import {
  CACHE_CONFIG,
  cacheConfig,
} from '../../../../common/config/cache.config.js';
import type { CacheConfig as CacheConfigType } from '../../../../common/config/cache.config.js';
import { CLOCK, RATE_LIMIT_STORE } from '../../ports/tokens.js';
import type { Clock } from '../../ports/clock.port.js';
import { RateLimitMemoryAdapter } from '../../adapters/rate-limit-memory.adapter.js';
import { RateLimitRedisAdapter } from '../../adapters/rate-limit-redis.adapter.js';
import { rateLimitConfig } from '../../../../common/config/rate-limit.config.js';
import { SlidingWindowRateLimitGuard } from '../../../../common/middleware/rate-limit.guard.js';

@Module({
  imports: [
    ConfigModule.forFeature(cacheConfig),
    ConfigModule.forFeature(rateLimitConfig),
  ],
  providers: [
    {
      provide: CLOCK,
      useFactory: (): Clock => ({ now: () => new Date() }),
    },
    {
      provide: RATE_LIMIT_STORE,
      useFactory: (cfg: CacheConfigType, clock: Clock) => {
        if (cfg.adapter === 'memory' || !cfg.redisUrl) {
          return new RateLimitMemoryAdapter(clock);
        }
        return new RateLimitRedisAdapter({ redisUrl: cfg.redisUrl });
      },
      inject: [CACHE_CONFIG, CLOCK],
    },
    { provide: APP_GUARD, useClass: SlidingWindowRateLimitGuard },
  ],
  exports: [CLOCK, RATE_LIMIT_STORE],
})
export class SlidingWindowRateLimitModule {}
