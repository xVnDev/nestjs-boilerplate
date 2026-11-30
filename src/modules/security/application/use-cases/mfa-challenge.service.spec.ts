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

  it('rejects expired', () => {
    vi.useFakeTimers();
    const svc = new MfaChallengeService(10);
    const token = svc.issue('u1');
    vi.advanceTimersByTime(20);
    expect(svc.consume(token)).toBeNull();
    vi.useRealTimers();
  });
});