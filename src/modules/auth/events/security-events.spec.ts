import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import {
  SECURITY_EVENT,
  SecurityEventType,
  clientDetails,
  emitSecurityEvent,
} from './security-events.js';

describe('security events', () => {
  it('uses a stable, unique name for every event', () => {
    const names = Object.values(SecurityEventType);

    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(
      expect.arrayContaining([
        'auth.sign_in.succeeded',
        'auth.sign_in.failed',
        'auth.sign_out',
        'auth.sign_out_everywhere',
        'auth.password.changed',
        'auth.password.reset',
        'auth.email.changed',
        'auth.mfa.enrollment_started',
        'auth.mfa.enrolled',
        'auth.mfa.enrollment_failed',
        'auth.mfa.verified',
        'auth.mfa.verification_failed',
        'auth.mfa.disabled',
        'auth.api_key.created',
        'auth.api_key.revoked',
        'auth.roles.changed',
        'auth.account.disabled',
        'auth.account.deleted',
      ]),
    );
  });
});

describe('clientDetails', () => {
  it('reads the address and the user agent of a request', () => {
    expect(
      clientDetails({
        ip: '203.0.113.7',
        headers: { 'user-agent': 'vitest' },
      }),
    ).toEqual({ ip: '203.0.113.7', userAgent: 'vitest' });
  });

  it('answers nulls when the request or its client details are absent', () => {
    expect(clientDetails()).toEqual({ ip: null, userAgent: null });
    expect(clientDetails({})).toEqual({ ip: null, userAgent: null });
  });
});

describe('emitSecurityEvent', () => {
  const event = {
    type: SecurityEventType.signInSucceeded,
    userId: 'user',
    ip: '203.0.113.7',
  };

  it('publishes the event on the security channel', () => {
    const events = { emit: vi.fn() };

    emitSecurityEvent(events as unknown as EventEmitter2, event);

    expect(events.emit).toHaveBeenCalledWith(SECURITY_EVENT, event);
  });

  it('logs a failed listener without failing the request', () => {
    const events = {
      emit: vi.fn(() => {
        throw new Error('listener down');
      }),
    };
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    expect(() =>
      emitSecurityEvent(events as unknown as EventEmitter2, event),
    ).not.toThrow();
    expect(error).toHaveBeenCalledWith(
      'A security event listener failed',
      expect.stringContaining('listener down'),
    );

    error.mockRestore();
  });

  it('logs a non-error failure as text', () => {
    const events = {
      emit: vi.fn(() => {
        throw 'listener down';
      }),
    };
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    emitSecurityEvent(events as unknown as EventEmitter2, event);

    expect(error).toHaveBeenCalledWith(
      'A security event listener failed',
      'listener down',
    );

    error.mockRestore();
  });
});
