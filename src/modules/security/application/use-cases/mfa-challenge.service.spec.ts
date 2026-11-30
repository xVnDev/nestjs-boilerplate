import { describe, expect, it, vi } from 'vitest';
import { MfaChallengeService } from './mfa-challenge.service.js';

describe('MfaChallengeService', () => {
  it('issues and consumes single-use', () => {
    const svc = new MfaChallengeService(1000);
    const token = svc.issue('u1');
    expect(svc.peek(token)?.userId).toBe('u1');
    expect(svc.consume(token)).toBe('u1');
    expect(svc.consume(token)).toBeNull();
  });

  it('peek returns null for consumed', () => {
    const svc = new MfaChallengeService(1000);
    const token = svc.issue('u1');
    svc.consume(token);
    expect(svc.peek(token)).toBeNull();
  });

  it('peek returns null for unknown', () => {
    const svc = new MfaChallengeService(1000);
    expect(svc.peek('nope')).toBeNull();
  });

  it('rejects expired consume', () => {
    vi.useFakeTimers();
    const svc = new MfaChallengeService(10);
    const token = svc.issue('u1');
    vi.advanceTimersByTime(20);
    expect(svc.consume(token)).toBeNull();
    vi.useRealTimers();
  });

  it('rejects expired peek', () => {
    vi.useFakeTimers();
    const svc = new MfaChallengeService(10);
    const token = svc.issue('u1');
    vi.advanceTimersByTime(20);
    expect(svc.peek(token)).toBeNull();
    vi.useRealTimers();
  });
});
