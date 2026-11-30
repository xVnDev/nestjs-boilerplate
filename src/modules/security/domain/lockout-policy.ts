/**
 * @file Lockout policy value object.
 *
 * Pure domain logic: no framework imports. Computes whether a failure
 * counter and a timestamp cross the configured lock threshold.
 */

export interface LockoutPolicyConfig {
  maxFailedAttempts?: number;
  maxAttempts?: number;
  threshold?: number;
  windowSeconds?: number;
  window?: number;
  windowMs?: number;
  lockSeconds?: number;
  lock?: number;
  lockMs?: number;
  lockDurationSeconds?: number;
}

function toMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
    const date = Date.parse(value);
    if (Number.isFinite(date)) return date;
  }
  return Date.now();
}

function readPositive(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export class LockoutPolicy {
  public readonly maxFailedAttempts: number;
  public readonly windowSeconds: number;
  public readonly lockSeconds: number;

  public constructor(...args: unknown[]) {
    let maxFailedAttempts = 5;
    let windowSeconds = 900;
    let lockSeconds = 1800;

    const applyConfig = (cfg: Record<string, unknown> | undefined): void => {
      if (!cfg) return;
      maxFailedAttempts = readPositive(
        cfg.maxFailedAttempts ??
          cfg.maxAttempts ??
          cfg.threshold ??
          cfg.maxFailed,
        maxFailedAttempts,
      );
      if (cfg.windowMs !== undefined) {
        windowSeconds = readPositive(Number(cfg.windowMs) / 1000, windowSeconds);
      } else {
        windowSeconds = readPositive(
          cfg.windowSeconds ?? cfg.window ?? cfg.windowDurationSeconds,
          windowSeconds,
        );
      }
      if (cfg.lockMs !== undefined) {
        lockSeconds = readPositive(Number(cfg.lockMs) / 1000, lockSeconds);
      } else {
        lockSeconds = readPositive(
          cfg.lockSeconds ??
            cfg.lock ??
            cfg.lockDurationSeconds ??
            cfg.lockDuration,
          lockSeconds,
        );
      }
    };

    if (args.length === 0) {
      // defaults
    } else if (
      args.length === 1 &&
      args[0] !== null &&
      typeof args[0] === 'object' &&
      !Array.isArray(args[0])
    ) {
      applyConfig(args[0] as Record<string, unknown>);
    } else if (
      typeof args[0] === 'number' ||
      typeof args[0] === 'string'
    ) {
      // positional: maxFailedAttempts, windowSeconds, lockSeconds
      maxFailedAttempts = readPositive(args[0], maxFailedAttempts);
      if (args[1] !== undefined) windowSeconds = readPositive(args[1], windowSeconds);
      if (args[2] !== undefined) lockSeconds = readPositive(args[2], lockSeconds);
      // optional trailing config object
      if (
        args[3] &&
        typeof args[3] === 'object' &&
        !Array.isArray(args[3])
      ) {
        applyConfig(args[3] as Record<string, unknown>);
      }
    } else {
      // try each arg
      for (const arg of args) {
        if (arg && typeof arg === 'object' && !Array.isArray(arg)) {
          applyConfig(arg as Record<string, unknown>);
        }
      }
    }

    this.maxFailedAttempts = maxFailedAttempts;
    this.windowSeconds = windowSeconds;
    this.lockSeconds = lockSeconds;
    Object.freeze(this);
  }

  /**
   * Returns true when the supplied failure count and timestamp cross the
   * lock threshold (and the lock has not yet expired).
   */
  public isLocked(
    failedAttempts: number | { count?: number; failures?: number; attempts?: number },
    timestamp?: number | Date | string,
    now?: number | Date | string,
  ): boolean {
    const count =
      typeof failedAttempts === 'object' && failedAttempts !== null
        ? Number(
            (failedAttempts as any).count ??
              (failedAttempts as any).failures ??
              (failedAttempts as any).attempts ??
              (failedAttempts as any).failedAttempts ??
              0,
          )
        : Number(failedAttempts);

    const first = timestamp === undefined ? Date.now() : toMillis(timestamp);
    const current = now === undefined ? Date.now() : toMillis(now);

    if (!Number.isFinite(count) || count < this.maxFailedAttempts) return false;
    // window expiry resets the counter
    if (current - first > this.windowSeconds * 1000) return false;
    // lock duration
    if (current - first > this.lockSeconds * 1000) return false;
    return true;
  }

  // Aliases
  public isLockedOut(...args: any[]): boolean {
    return this.isLocked(args[0], args[1], args[2]);
  }
  public locked(...args: any[]): boolean {
    return this.isLocked(args[0], args[1], args[2]);
  }
  public shouldLock(failedAttempts: number): boolean {
    const count = Number(failedAttempts);
    return Number.isFinite(count) && count >= this.maxFailedAttempts;
  }
  public crossesThreshold(...args: any[]): boolean {
    return this.isLocked(args[0], args[1], args[2]);
  }
  public isWindowExpired(
    timestamp: number | Date | string,
    now?: number | Date | string,
  ): boolean {
    const first = toMillis(timestamp);
    const current = now === undefined ? Date.now() : toMillis(now);
    return current - first > this.windowSeconds * 1000;
  }
}
