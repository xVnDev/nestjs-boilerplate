import { describe, expect, it } from 'vitest';
import { OtpNotifierMemoryAdapter } from './otp-notifier.memory.adapter.js';

describe('OtpNotifierMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new OtpNotifierMemoryAdapter()).toBeDefined();
  });
});
