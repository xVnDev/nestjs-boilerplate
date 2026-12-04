/**
 * @file Redis/Keyv-backed {@link RateLimitStore} adapter.
 *
 * Stores timestamps per key in a Keyv-compatible backend. Operations are
 * serialized per storage key to avoid concurrent read-modify-write races.
 */

import {
  resolveKeyvArgs,
  type KeyvLike,
} from '../../../common/keyv/keyv-adapter.utils.js';
import type { RateLimitStore } from '../ports/rate-limit-store.port.js';

interface WindowState {
  timestamps: number[];
}

function parseState(raw: unknown): WindowState | null {
  if (raw && typeof raw === 'object') {
    const timestamps = (raw as { timestamps?: unknown }).timestamps;
    if (
      Array.isArray(timestamps) &&
      timestamps.every((t) => typeof t === 'number')
    ) {
      return { timestamps: [...timestamps] };
    }
  }
  if (typeof raw === 'string') {
    try {
      return parseState(JSON.parse(raw) as unknown);
    } catch {
      return null;
    }
  }
  return null;
}

export class RateLimitRedisAdapter implements RateLimitStore {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;
  private readonly queues = new Map<string, Promise<unknown>>();

  public constructor(...args: unknown[]) {
    const resolved = resolveKeyvArgs(args, ['namespace', 'redisUrl']);
    this.keyv = resolved.keyv;
    this.namespace = resolved.namespace ?? 'nestjs-ddd:rate-limit';
  }

  public async increment(
    key: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    const storeKey = this.keyOf(key);
    return this.enqueue(storeKey, async () => {
      const state = (await this.readState(storeKey, now, windowMs)) ?? {
        timestamps: [],
      };
      state.timestamps.push(now);
      const active = this.prune(state.timestamps, now, windowMs);
      await this.keyv.set(
        storeKey,
        JSON.stringify({ timestamps: active }),
        windowMs,
      );
      return active.length;
    });
  }

  public async reset(key: string): Promise<void> {
    const storeKey = this.keyOf(key);
    await this.enqueue(storeKey, async () => {
      await this.keyv.delete(storeKey);
    });
  }

  private keyOf(key: string): string {
    return `${this.namespace}:${key}`;
  }

  private async readState(
    storeKey: string,
    now: number,
    windowMs: number,
  ): Promise<WindowState | null> {
    const raw = await this.keyv.get(storeKey);
    const state = parseState(raw);
    if (!state) return null;
    state.timestamps = this.prune(state.timestamps, now, windowMs);
    return state;
  }

  private prune(timestamps: number[], now: number, windowMs: number): number[] {
    const threshold = now - windowMs;
    return timestamps.filter((timestamp) => timestamp > threshold);
  }

  private enqueue<T>(storeKey: string, task: () => Promise<T>): Promise<T> {
    const prior = this.queues.get(storeKey) ?? Promise.resolve();
    const run = prior.then(task, task);
    this.queues.set(
      storeKey,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  }
}
