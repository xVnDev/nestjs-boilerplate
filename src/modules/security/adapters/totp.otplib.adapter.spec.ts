import { describe, expect, it } from 'vitest';
import { TotpOtplibAdapter } from './totp.otplib.adapter.js';

describe('TotpOtplibAdapter', () => {
  it('instantiates', () => {
    expect(new TotpOtplibAdapter()).toBeDefined();
  });

  it('exposes window', () => {
    expect(new TotpOtplibAdapter(2).window).toBe(2);
  });
});
