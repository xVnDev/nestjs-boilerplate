/**
 * @file In-memory token blacklist fallback with TTL cleanup.
 */

import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';

interface MemoryTokenBlacklistOptions {
  sweepIntervalMs?: number;
  intervalMs?: number;
  interval?: number;
  sweepInterval?: number;
}

@Injectable()
export class MemoryTokenBlacklistAdapter
  implements TokenBlacklist, OnModuleInit, OnModuleDestroy
{
  private readonly store = new Map<string, number>();
  private readonly sweepIntervalMs: number;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  public constructor(
    ...args: Array<number | MemoryTokenBlacklistOptions | undefined>
  ) {
    let interval = 60_000;
    for (const arg of args) {
      if (arg === undefined) continue;
      if (typeof arg === 'number') {
        interval = arg;
      } else {
        const opts = arg as MemoryTokenBlacklistOptions;
        interval =
          opts.sweepIntervalMs ??
          opts.intervalMs ??
          opts.interval ??
          opts.sweepInterval ??
          interval;
      }
    }
    this.sweepIntervalMs = Math.max(0, interval);
  }

  public onModuleInit(): void {
    if (this.sweepIntervalMs <= 0 || this.intervalHandle) return;
    this.intervalHandle = setInterval(
      () => this.sweep(),
      this.sweepIntervalMs,
    );
    // Allow the process to exit even if the timer is active.
    this.intervalHandle.unref?.();
  }

  public onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  public start(): void {
    this.onModuleInit();
  }

  public stop(): void {
    this.onModuleDestroy();
  }

  private now(): number {
    return Date.now();
  }

  private sweep(): void {
    const now = this.now();
    for (const [jti, expiresAt] of this.store) {
      if (expiresAt <= now) {
        this.store.delete(jti);
      }
    }
  }

  public async add(jti: string, expiresAt: Date): Promise<void> {
    this.store.set(jti, expiresAt.getTime());
  }

  public async has(jti: string): Promise<boolean> {
    const expiresAt = this.store.get(jti);
    if (expiresAt === undefined) return false;
    if (expiresAt <= this.now()) {
      this.store.delete(jti);
      return false;
    }
    return true;
  }

  public async delete(jti: string): Promise<void> {
    this.store.delete(jti);
  }
}

