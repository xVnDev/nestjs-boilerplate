/**
 * @file Unit tests for the TOTP enrollment entity.
 */

import { describe, expect, it } from 'vitest';
import { TotpEnrollment } from './totp-enrollment.entity.js';

describe('TotpEnrollment', () => {
  it('creates disabled enrollment', () => {
    const e = TotpEnrollment.create('u1', 'SECRET');
    expect(e.userId).toBe('u1');
    expect(e.secret).toBe('SECRET');
    expect(e.enabled).toBe(false);
  });

  it('enables and disables', () => {
    const e = new TotpEnrollment('u1', 'SECRET', false);
    e.enable();
    expect(e.enabled).toBe(true);
    e.disable();
    expect(e.enabled).toBe(false);
  });

  it('constructs with enabled flag', () => {
    const e = new TotpEnrollment('u1', 'SECRET', true);
    expect(e.enabled).toBe(true);
  });
});
