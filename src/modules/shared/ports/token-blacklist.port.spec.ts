import { describe, expect, it, vi } from 'vitest';
import type { TokenBlacklist } from './token-blacklist.port.js';

describe('TokenBlacklist port', () => {
  it('compiles against a vi.fn-backed fake', async () => {
    const fake: TokenBlacklist = {
      add: vi.fn(async () => undefined),
      has: vi.fn(async () => false),
      delete: vi.fn(async () => undefined),
    };

    await fake.add('jti-1', new Date(Date.now() + 1000));
    expect(await fake.has('jti-1')).toBe(false);
    await fake.delete('jti-1');
    expect(fake.add).toHaveBeenCalled();
  });
});
