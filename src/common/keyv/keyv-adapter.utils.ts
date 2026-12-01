/**
 * @file Shared helpers for Keyv/Redis-backed security adapters.
 *
 * Both `OtpRedisAdapter` and `RedisLockoutStoreAdapter` (and any future
 * Keyv-backed adapter) parse their variadic constructor arguments the same
 * way: a Keyv-like instance, an options bag, positional numbers, a namespace
 * string or a Redis URL. Centralising that logic here removes the
 * duplication while keeping each adapter's domain behaviour intact.
 */

import Keyv from 'keyv';

export type KeyvLike = {
  get(key: string): Promise<unknown> | unknown;
  set(key: string, value: unknown, ttl?: number): Promise<unknown> | unknown;
  delete(key: string): Promise<boolean> | boolean;
  has?(key: string): Promise<boolean> | boolean;
};

export function isKeyvLike(value: unknown): value is KeyvLike {
  return (
    !!value &&
    typeof value === 'object' &&
    ('get' in (value as Record<string, unknown>) ||
      'set' in (value as Record<string, unknown>))
  );
}

export interface ResolvedKeyvArgs {
  keyv: KeyvLike;
  namespace: string | undefined;
  redisUrl: string | undefined;
  numbers: number[];
  options: Record<string, unknown>;
}

/**
 * Resolves a Keyv instance plus the leftover constructor arguments from a
 * variadic adapter constructor.
 *
 * @param args - Raw constructor arguments.
 * @param optionKeys - Option-bag keys recognised by the calling adapter.
 * @returns Resolved Keyv instance and parsed leftovers.
 */
export function resolveKeyvArgs(
  args: readonly unknown[],
  optionKeys: readonly string[] = [],
): ResolvedKeyvArgs {
  const commonOptionKeys = ['keyv', 'namespace', 'redisUrl'];
  const recognised = new Set([...commonOptionKeys, ...optionKeys]);

  let keyv: KeyvLike | undefined;
  let namespace: string | undefined;
  let redisUrl: string | undefined;
  const numbers: number[] = [];
  const options: Record<string, unknown> = {};

  for (const arg of args) {
    if (arg === undefined) continue;
    if (isKeyvLike(arg)) {
      keyv = arg;
    } else if (typeof arg === 'number') {
      numbers.push(arg);
    } else if (typeof arg === 'string') {
      if (arg.startsWith('redis://') || arg.startsWith('rediss://')) {
        redisUrl = arg;
        if (!keyv) keyv = new Keyv() as unknown as KeyvLike;
      } else {
        namespace = arg;
      }
    } else if (arg && typeof arg === 'object') {
      const o = arg as Record<string, unknown>;
      if (!Object.keys(o).some((k) => recognised.has(k))) continue;
      if (o.keyv && isKeyvLike(o.keyv)) keyv = o.keyv as KeyvLike;
      if (typeof o.namespace === 'string') namespace = o.namespace;
      if (typeof o.redisUrl === 'string') {
        redisUrl = o.redisUrl;
        if (!keyv) keyv = new Keyv() as unknown as KeyvLike;
      }
      for (const [k, v] of Object.entries(o)) {
        if (k !== 'keyv') options[k] = v;
      }
    }
  }

  if (!keyv) keyv = new Keyv() as unknown as KeyvLike;

  return { keyv, namespace, redisUrl, numbers, options };
}
