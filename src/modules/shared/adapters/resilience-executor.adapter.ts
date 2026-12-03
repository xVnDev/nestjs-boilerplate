/**
 * @file Circuit-breaker-backed resilience executor adapter.
 */

import type { CachePort } from '../ports/cache.port.js';
import type { CircuitBreakerPort } from '../ports/circuit-breaker.port.js';
import type { ResilienceExecutor } from '../ports/resilience-executor.port.js';
import type { ResilienceConfig } from '../../../common/config/resilience.config.js';

export interface ResilienceFallback {
  get<T>(key: string): Promise<T | null | undefined> | T | null | undefined;
}

export class ResilienceExecutorAdapter implements ResilienceExecutor {
  public constructor(
    private readonly breaker: CircuitBreakerPort,
    private readonly config: ResilienceConfig,
    private readonly fallback?: ResilienceFallback | CachePort,
  ) {}

  public async execute<T>(operation: () => Promise<T>, key: string): Promise<T> {
    if (!this.config.enabled) {
      return operation();
    }

    try {
      return await this.breaker.execute(key, operation);
    } catch (error) {
      if (this.isOpenError(error) && this.fallback) {
        const value = await this.fallback.get<T>(key);
        if (value !== null && value !== undefined) {
          return value;
        }
      }
      throw error;
    }
  }

  private isOpenError(error: unknown): boolean {
    return error instanceof Error && /open/i.test(error.message);
  }
}
