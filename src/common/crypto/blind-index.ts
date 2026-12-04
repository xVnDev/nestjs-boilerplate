/**
 * @file Blind index helper for encrypted columns.
 */

import { createHmac } from 'node:crypto';

export interface BlindIndexOptions {
  /** Dedicated HMAC key (base64 or utf8). */
  key?: string;
  /** Optional context to separate indexes. */
  context?: string;
}

let registeredBlindIndexKey: string | undefined;

export function registerBlindIndexKey(key: string): void {
  registeredBlindIndexKey = key;
}

export function clearBlindIndexKey(): void {
  registeredBlindIndexKey = undefined;
}

function normalizeKey(key: string): Buffer {
  const b64 = Buffer.from(key, 'base64');
  // if base64 round-trips to 32 bytes, treat as base64 key material
  if (b64.length === 32 && b64.toString('base64') === key.replace(/\s+/g, '')) {
    return b64;
  }
  return Buffer.from(key, 'utf8');
}

export function blindIndex(
  plaintext: string,
  options: BlindIndexOptions = {},
): string {
  const rawKey = options.key ?? registeredBlindIndexKey;
  if (!rawKey) {
    throw new Error('Blind index key not configured');
  }
  const key = normalizeKey(rawKey);
  const hmac = createHmac('sha256', key);
  if (options.context) {
    hmac.update(options.context, 'utf8');
    hmac.update('\0', 'utf8');
  }
  hmac.update(plaintext, 'utf8');
  return hmac.digest('hex');
}
