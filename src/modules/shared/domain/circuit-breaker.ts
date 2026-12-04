/**
 * @file Pure circuit-breaker state machine.
 *
 * Framework-free domain object. Time is provided by an injected clock.
 */

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerClock {
  now(): Date;
}

export interface CircuitBreakerOptions {
  failureThreshold: number;
  resetTimeoutMs: number;
  halfOpenMaxCalls?: number;
}

export class CircuitBreaker {
  private breakerState: CircuitBreakerState = 'CLOSED';
  private failures = 0;
  private openedAt = 0;
  private halfOpenCalls = 0;

  public constructor(
    private readonly clock: CircuitBreakerClock,
    private readonly options: CircuitBreakerOptions,
  ) {}

  public state(now: number = this.nowMs()): CircuitBreakerState {
    this.maybeTransition(now);
    return this.breakerState;
  }

  public canExecute(now: number = this.nowMs()): boolean {
    this.maybeTransition(now);
    if (this.breakerState === 'OPEN') return false;
    if (
      this.breakerState === 'HALF_OPEN' &&
      this.halfOpenCalls >= (this.options.halfOpenMaxCalls ?? 1)
    ) {
      return false;
    }
    if (this.breakerState === 'HALF_OPEN') {
      this.halfOpenCalls += 1;
    }
    return true;
  }

  public onSuccess(): void {
    this.failures = 0;
    this.halfOpenCalls = 0;
    this.breakerState = 'CLOSED';
  }

  public onFailure(now: number = this.nowMs()): void {
    this.failures += 1;
    if (
      this.breakerState === 'HALF_OPEN' ||
      this.failures >= this.options.failureThreshold
    ) {
      this.trip(now);
    }
  }

  private trip(now: number): void {
    this.breakerState = 'OPEN';
    this.openedAt = now;
    this.halfOpenCalls = 0;
  }

  private maybeTransition(now: number): void {
    if (
      this.breakerState === 'OPEN' &&
      now - this.openedAt >= this.options.resetTimeoutMs
    ) {
      this.breakerState = 'HALF_OPEN';
      this.halfOpenCalls = 0;
    }
  }

  private nowMs(): number {
    return this.clock.now().getTime();
  }
}
