/**
 * @file In-memory lockout store adapter spec.
 */

import { describe, expect, it } from 'vitest';
import { InMemoryLockoutStoreAdapter } from './lockout-store.memory.adapter.js';

describe('InMemoryLockoutStoreAdapter', () => {
  it('instantiates', () => {
    expect(new InMemoryLockoutStoreAdapter()).toBeDefined();
  });
});
