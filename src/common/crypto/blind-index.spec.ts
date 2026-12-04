/**
 * @file Blind index helper spec.
 */

import { describe, expect, it } from 'vitest';
import {
  blindIndex,
  clearBlindIndexKey,
  registerBlindIndexKey,
} from './blind-index.js';

describe('blindIndex', () => {
  it('is deterministic for equal plaintext', () => {
    const key = Buffer.alloc(32, 9).toString('base64');
    expect(blindIndex('alice@example.com', { key })).toBe(
      blindIndex('alice@example.com', { key }),
    );
  });

  it('is key-dependent', () => {
    const key1 = Buffer.alloc(32, 1).toString('base64');
    const key2 = Buffer.alloc(32, 2).toString('base64');
    expect(blindIndex('alice@example.com', { key: key1 })).not.toBe(
      blindIndex('alice@example.com', { key: key2 }),
    );
  });

  it('produces different digests for different plaintext', () => {
    const key = Buffer.alloc(32, 3).toString('base64');
    expect(blindIndex('alice@example.com', { key })).not.toBe(
      blindIndex('bob@example.com', { key }),
    );
  });

  it('supports context separation', () => {
    const key = Buffer.alloc(32, 4).toString('base64');
    expect(blindIndex('x', { key, context: 'user.email' })).not.toBe(
      blindIndex('x', { key, context: 'user.phone' }),
    );
  });

  it('uses registered key when options.key omitted', () => {
    const key = Buffer.alloc(32, 5).toString('base64');
    registerBlindIndexKey(key);
    try {
      expect(blindIndex('a')).toBe(blindIndex('a', { key }));
    } finally {
      clearBlindIndexKey();
    }
  });

  it('throws when no key configured', () => {
    clearBlindIndexKey();
    expect(() => blindIndex('a')).toThrow(/Blind index key not configured/);
  });

  it('accepts utf8 key material', () => {
    expect(blindIndex('a', { key: 'plain-secret-key' })).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });
});
