/**
 * @file MFA challenge service (pending challenge store).
 */

import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

interface Challenge {
  userId: string;
  expiresAt: number;
  consumed: boolean;
}

@Injectable()
export class MfaChallengeService {
  private readonly challenges = new Map<string, Challenge>();
  private readonly ttlMs: number;

  public constructor(ttlMs: number = 5 * 60 * 1000) {
    this.ttlMs = ttlMs;
  }

  public issue(userId: string): string {
    const token = randomUUID();
    this.challenges.set(token, {
      userId,
      expiresAt: Date.now() + this.ttlMs,
      consumed: false,
    });
    return token;
  }

  public peek(token: string): { userId: string } | null {
    const c = this.challenges.get(token);
    if (!c) return null;
    if (c.consumed) return null;
    if (Date.now() > c.expiresAt) {
      this.challenges.delete(token);
      return null;
    }
    return { userId: c.userId };
  }

  public consume(token: string): string | null {
    const c = this.challenges.get(token);
    if (!c) return null;
    if (c.consumed) return null;
    if (Date.now() > c.expiresAt) {
      this.challenges.delete(token);
      return null;
    }
    c.consumed = true;
    this.challenges.delete(token);
    return c.userId;
  }
}