/**
 * @file Resilience module registering circuit breaker and executor adapters.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  CACHE_PORT,
  CIRCUIT_BREAKER_PORT,
  RESILIENCE_EXECUTOR,
} from '../../ports/tokens.js';
import { InProcessCircuitBreakerAdapter } from './in-process-circuit-breaker.adapter.js';
import { ResilienceExecutorAdapter } from '../../adapters/resilience-executor.adapter.js';
import {
  resilienceConfig,
  RESILIENCE_CONFIG,
} from '../../../../common/config/resilience.config.js';
import type { ResilienceConfig as ResilienceConfigType } from '../../../../common/config/resilience.config.js';
import type { CircuitBreakerPort } from '../../ports/circuit-breaker.port.js';
import { CacheModule } from '../cache/cache.module.js';
import { MetricsService } from '../../../../common/metrics/metrics.service.js';

@Module({
  imports: [ConfigModule.forFeature(resilienceConfig), CacheModule],
  providers: [
    {
      provide: CIRCUIT_BREAKER_PORT,
      useFactory: (cfg: ResilienceConfigType) => {
        return new InProcessCircuitBreakerAdapter({
          failureThreshold: cfg.failureThreshold,
          resetTimeoutMs: cfg.resetTimeoutMs,
          halfOpenMaxCalls: cfg.halfOpenMaxCalls,
          clock: { now: () => new Date() },
        });
      },
      inject: [RESILIENCE_CONFIG],
    },
    {
      provide: RESILIENCE_EXECUTOR,
      useFactory: (
        breaker: CircuitBreakerPort,
        cfg: ResilienceConfigType,
        cache: { get<T>(key: string): Promise<T | null> },
        metrics?: MetricsService,
      ) => new ResilienceExecutorAdapter(breaker, cfg, cache, {}, metrics),
      inject: [
        CIRCUIT_BREAKER_PORT,
        RESILIENCE_CONFIG,
        CACHE_PORT,
        { token: MetricsService, optional: true },
      ],
    },
  ],
  exports: [CIRCUIT_BREAKER_PORT, RESILIENCE_EXECUTOR],
})
export class ResilienceModule {}
