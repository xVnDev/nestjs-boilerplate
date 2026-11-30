import { describe, expect, it } from 'vitest';
import { MagicLinkTokenRedisAdapter } from './magic-link-token.redis.adapter.js';

describe('MagicLinkTokenRedisAdapter', () => {
  it('instantiates', () => {
    expect(new MagicLinkTokenRedisAdapter()).toBeDefined();
  });
});