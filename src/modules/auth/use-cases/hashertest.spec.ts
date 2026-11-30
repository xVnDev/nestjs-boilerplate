import { describe, expect, it, vi } from 'vitest';
import { isHasher } from './auth-use-case-guards.js';

describe('isHasher', () => {
  it('detects', () => {
    const h = { hash: vi.fn(), verify: vi.fn() };
    expect(isHasher(h)).toBe(true);
  });
});
