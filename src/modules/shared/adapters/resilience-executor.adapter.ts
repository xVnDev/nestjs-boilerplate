/**
 * @file Circuit-breaker-backed resilience executor adapter.
 */

import type { CachePort } from '../ports/cache.port.js';
import type {
  CircuitBreakerPort,
  CircuitState,
} from '../ports/circuit-breaker.port.js';
import type { ResilienceExecutor } from '../ports/resilience-executor.port.js';
import type { ResilienceConfig } from '../../../common/config/resilience.config.js';
import type { MetricsService } from '../../../common/metrics/metrics.service.js';

export interface ResilienceFallback {
  get<T>(key: string): Promise<T | null | undefined> | T | null | undefined;
}

export interface CircuitBreakerStateChangeEvent {
  key: string;
  previous: CircuitState;
  current: CircuitState;
  at: string;
}

export interface ResilienceExecutorOptions {
  onStateChange?: (event: CircuitBreakerStateChangeEvent) => void;
  now?: () => Date;
}

export class ResilienceExecutorAdapter implements ResilienceExecutor {
  private readonly lastStates = new Map<string, CircuitState>();

  public constructor(
    private readonly breaker: CircuitBreakerPort,
    private readonly config: ResilienceConfig,
    private readonly fallback?: ResilienceFallback | CachePort,
    private readonly options: ResilienceExecutorOptions = {},
    private readonly metrics?: MetricsService,
  ) {}

  public async execute<T>(
    operation: () => Promise<T>,
    key: string,
  ): Promise<T> {
    if (!this.config.enabled) {
      return operation();
    }

    const before = this.breaker.state(key);
    this.recordTransition(key, before);
    try {
      const result = await this.breaker.execute(key, operation);
      this.recordTransition(key, this.breaker.state(key));
      return result;
    } catch (error) {
      this.recordTransition(key, this.breaker.state(key));
      if (this.isOpenError(error) && this.fallback) {
        const value = await this.fallback.get<T>(key);
        if (value !== null && value !== undefined) {
          return value;
        }
      }
      throw error;
    }
  }

  private recordTransition(key: string, current: CircuitState): void {
    const previous = this.lastStates.get(key) ?? 'CLOSED';
    if (previous !== current) {
      this.lastStates.set(key, current);
      this.metrics?.recordCircuitBreakerTransition({ key, previous, current });
      this.options.onStateChange?.({
        key,
        previous,
        current,
        at: (this.options.now ?? (() => new Date()))().toISOString(),
      });
      return;
    }
    if (!this.lastStates.has(key)) {
      this.lastStates.set(key, current);
    }
  }

  private isOpenError(error: unknown): boolean {
    return error instanceof Error && /open/i.test(error.message);
  }
}
