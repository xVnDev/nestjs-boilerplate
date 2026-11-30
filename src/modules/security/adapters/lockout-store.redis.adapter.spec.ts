/**
 * @file Redis lockout store adapter spec.
 */

import { describe, expect, it } from 'vitest';
import Keyv from 'keyv';
import { RedisLockoutStoreAdapter } from './lockout-store.redis.adapter.js';

describe('RedisLockoutStoreAdapter', () => {
  it('instantiates', () => {
    expect(new RedisLockoutStoreAdapter(new Keyv())).toBeDefined();
  });
});
