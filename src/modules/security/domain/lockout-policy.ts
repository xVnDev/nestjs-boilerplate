/**
 * @file Lockout policy value object.
 *
 * Pure domain logic: no framework imports. Supports TEMPORARY and
 * PERMANENT lockout levels with configurable thresholds/durations.
 */

export type LockoutLevel = 'temporary' | 'permanent';
export type LockoutStatus = 'active' | 'temporary' | 'permanent';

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
  temporaryLockSeconds?: number;
  temporaryLockMs?: number;
  permanentAfterCycles?: number;
  permanentAfter?: number;
}

export interface LockoutState {
  failedAttempts: number;
  firstFailedAt?: number | Date | string | null;
  lockedUntil?: number | Date | string | null;
  lockoutLevel?: LockoutLevel | null;
  temporaryLockCount?: number;
}

export interface LockoutDecision {
  status: LockoutStatus;
  level: LockoutLevel | null;
  locked: boolean;
  failedAttempts: number;
  temporaryLockCount: number;
  lockedUntil: number | null;
  reason:
    | 'ok'
    | 'temporary-active'
    | 'temporary-applied'
    | 'temporary-escalated-to-permanent'
    | 'permanent-active'
    | 'permanent-applied';
}

function toMillis(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
    const date = Date.parse(value);
    if (Number.isFinite(date)) return date;
  }
  return null;
}

function readPositive(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readNonNegativeInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback;
}

export class LockoutPolicy {
  public readonly maxFailedAttempts: number;
  public readonly windowSeconds: number;
  public readonly lockSeconds: number;
  public readonly temporaryLockSeconds: number;
  public readonly permanentAfterCycles: number;

  public constructor(...args: unknown[]) {
    let maxFailedAttempts = 5;
    let windowSeconds = 900;
    let temporaryLockSeconds = 1800;
    let permanentAfterCycles = 3;

    const applyConfig = (cfg: Record<string, unknown> | undefined): void => {
      const c = cfg ?? {};
      maxFailedAttempts = readPositive(
        c.maxFailedAttempts ?? c.maxAttempts ?? c.threshold ?? c.maxFailed,
        maxFailedAttempts,
      );
      if (c.windowMs !== undefined) {
        windowSeconds = readPositive(Number(c.windowMs) / 1000, windowSeconds);
      } else {
        windowSeconds = readPositive(
          c.windowSeconds ?? c.window ?? c.windowDurationSeconds,
          windowSeconds,
        );
      }

      if (c.temporaryLockMs !== undefined) {
        temporaryLockSeconds = readPositive(
          Number(c.temporaryLockMs) / 1000,
          temporaryLockSeconds,
        );
      } else if (c.temporaryLockSeconds !== undefined) {
        temporaryLockSeconds = readPositive(
          c.temporaryLockSeconds,
          temporaryLockSeconds,
        );
      } else if (c.lockMs !== undefined) {
        temporaryLockSeconds = readPositive(
          Number(c.lockMs) / 1000,
          temporaryLockSeconds,
        );
      } else if (
        c.lockSeconds !== undefined ||
        c.lock !== undefined ||
        c.lockDurationSeconds !== undefined ||
        c.lockDuration !== undefined
      ) {
        temporaryLockSeconds = readPositive(
          c.lockSeconds ?? c.lock ?? c.lockDurationSeconds ?? c.lockDuration,
          temporaryLockSeconds,
        );
      }

      permanentAfterCycles = readPositive(
        c.permanentAfterCycles ?? c.permanentAfter,
        permanentAfterCycles,
      );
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
    } else if (typeof args[0] === 'number' || typeof args[0] === 'string') {
      maxFailedAttempts = readPositive(args[0], maxFailedAttempts);
      if (args[1] !== undefined)
        windowSeconds = readPositive(args[1], windowSeconds);
      if (args[2] !== undefined)
        temporaryLockSeconds = readPositive(args[2], temporaryLockSeconds);
      if (
        args[3] !== undefined &&
        (typeof args[3] === 'number' || typeof args[3] === 'string')
      ) {
        permanentAfterCycles = readPositive(args[3], permanentAfterCycles);
      }
      const trailing = args[args.length - 1];
      if (
        args.length > 1 &&
        trailing &&
        typeof trailing === 'object' &&
        !Array.isArray(trailing)
      ) {
        applyConfig(trailing as Record<string, unknown>);
      }
    } else {
      for (const arg of args) {
        if (arg && typeof arg === 'object' && !Array.isArray(arg)) {
          applyConfig(arg as Record<string, unknown>);
        }
      }
    }

    this.maxFailedAttempts = maxFailedAttempts;
    this.windowSeconds = windowSeconds;
    this.lockSeconds = temporaryLockSeconds;
    this.temporaryLockSeconds = temporaryLockSeconds;
    this.permanentAfterCycles = permanentAfterCycles;
    Object.freeze(this);
  }

  /**
   * Legacy helper: returns true when failure count and timestamp cross the
   * temporary lock threshold and the lock has not expired.
   */
  public isLocked(
    failedAttempts:
      | number
      | {
          count?: number;
          failures?: number;
          attempts?: number;
          failedAttempts?: number;
        },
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

    const first = toMillis(timestamp) ?? Date.now();
    const current = toMillis(now) ?? Date.now();

    if (!Number.isFinite(count) || count < this.maxFailedAttempts) return false;
    if (current - first > this.windowSeconds * 1000) return false;
    if (current - first > this.temporaryLockSeconds * 1000) return false;
    return true;
  }

  public evaluate(
    state: LockoutState,
    now: number | Date | string,
  ): LockoutDecision {
    const current = toMillis(now) ?? Date.now();
    const failedAttempts = readNonNegativeInt(state?.failedAttempts, 0);
    const temporaryLockCount = readNonNegativeInt(
      (state as any)?.temporaryLockCount ??
        (state as any)?.lockCycles ??
        (state as any)?.cycles,
      0,
    );
    const lockedUntil = toMillis(state?.lockedUntil);
    const level = (state?.lockoutLevel ??
      (state as any)?.level ??
      null) as LockoutLevel | null;

    if (level === 'permanent') {
      return {
        status: 'permanent',
        level: 'permanent',
        locked: true,
        failedAttempts,
        temporaryLockCount,
        lockedUntil: null,
        reason: 'permanent-active',
      };
    }

    if (
      level === 'temporary' &&
      lockedUntil !== null &&
      current < lockedUntil
    ) {
      return {
        status: 'temporary',
        level: 'temporary',
        locked: true,
        failedAttempts,
        temporaryLockCount,
        lockedUntil,
        reason: 'temporary-active',
      };
    }

    const firstFailedAt = toMillis(state?.firstFailedAt);
    const windowExpired =
      firstFailedAt !== null &&
      current - firstFailedAt > this.windowSeconds * 1000;
    const effectiveFailures = windowExpired ? 0 : failedAttempts;

    // Legacy/back-compat: explicit lock level missing but threshold reached.
    if (
      level === null &&
      lockedUntil === null &&
      firstFailedAt !== null &&
      effectiveFailures >= this.maxFailedAttempts
    ) {
      const legacyLockedUntil =
        firstFailedAt + this.temporaryLockSeconds * 1000;
      if (current < legacyLockedUntil) {
        return {
          status: 'temporary',
          level: 'temporary',
          locked: true,
          failedAttempts: effectiveFailures,
          temporaryLockCount: Math.max(temporaryLockCount, 1),
          lockedUntil: legacyLockedUntil,
          reason: 'temporary-active',
        };
      }
    }

    return {
      status: 'active',
      level: null,
      locked: false,
      failedAttempts: effectiveFailures,
      temporaryLockCount,
      lockedUntil: null,
      reason: 'ok',
    };
  }

  public registerFailure(
    state: LockoutState,
    now: number | Date | string,
  ): LockoutDecision {
    const current = toMillis(now) ?? Date.now();
    const active = this.evaluate(state, current);
    if (active.locked) return active;

    const baseTemporaryCount = readNonNegativeInt(
      (state as any)?.temporaryLockCount ??
        (state as any)?.lockCycles ??
        (state as any)?.cycles,
      0,
    );
    const previousFirst = toMillis(state?.firstFailedAt);
    const windowExpired =
      previousFirst !== null &&
      current - previousFirst > this.windowSeconds * 1000;
    const failedAttempts = (windowExpired ? 0 : active.failedAttempts) + 1;

    if (failedAttempts < this.maxFailedAttempts) {
      return {
        status: 'active',
        level: null,
        locked: false,
        failedAttempts,
        temporaryLockCount: baseTemporaryCount,
        lockedUntil: null,
        reason: 'ok',
      };
    }

    const temporaryLockCount = baseTemporaryCount + 1;
    if (temporaryLockCount >= this.permanentAfterCycles) {
      return {
        status: 'permanent',
        level: 'permanent',
        locked: true,
        failedAttempts,
        temporaryLockCount,
        lockedUntil: null,
        reason:
          baseTemporaryCount > 0
            ? 'temporary-escalated-to-permanent'
            : 'permanent-applied',
      };
    }

    return {
      status: 'temporary',
      level: 'temporary',
      locked: true,
      failedAttempts,
      temporaryLockCount,
      lockedUntil: current + this.temporaryLockSeconds * 1000,
      reason: 'temporary-applied',
    };
  }

  // Aliases / compatibility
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
    const first = toMillis(timestamp) ?? Date.now();
    const current = toMillis(now) ?? Date.now();
    return current - first > this.windowSeconds * 1000;
  }
}
