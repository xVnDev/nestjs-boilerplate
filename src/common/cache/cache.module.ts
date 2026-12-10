import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service.js';

/**
 * App-wide helpers on top of the global `CacheModule`: inject `CacheService`
 * to load cache entries with single-flight protection.
 */
@Global()
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class AppCacheModule {}
