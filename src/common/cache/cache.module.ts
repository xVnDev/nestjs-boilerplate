import { Global, Module } from '@nestjs/common';
import { CacheThrottlerStorage } from './cache-throttler.storage.js';
import { CacheService } from './cache.service.js';

/**
 * App-wide helpers on top of the global `CacheModule`: inject `CacheService`
 * to load cache entries with single-flight protection, and
 * `CacheThrottlerStorage` to count rate limits in the shared cache.
 */
@Global()
@Module({
  providers: [CacheService, CacheThrottlerStorage],
  exports: [CacheService, CacheThrottlerStorage],
})
export class AppCacheModule {}
