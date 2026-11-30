import { describe, expect, it } from 'vitest';
import { OtpRedisAdapter } from './otp.redis.adapter.js';

describe('OtpRedisAdapter', () => {
  it('instantiates', () => {
    expect(new OtpRedisAdapter()).toBeDefined();
  });
});