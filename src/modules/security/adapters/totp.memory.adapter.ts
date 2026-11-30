/**
 * @file Deterministic in-memory TOTP fallback adapter.
 */

import { generateSecret as otplibGenerateSecret, generateURI, verify as otplibVerify } from 'otplib';
import type { TotpPort } from '../domain/ports/totp.port.js';

interface MemClock {
  now(): Date | number;
}

interface MemOptions {
  window?: number;
  clock?: MemClock;
  secret?: string;
}

function toSeconds(now: Date | number): number {
  const ms = now instanceof Date ? now.getTime() : Number(now);
  return Math.floor(ms / 1000);
}

export class TotpMemoryAdapter implements TotpPort {
  public readonly window: number;
  private readonly clock: MemClock;
  private readonly secret: string;

  public constructor(...args: unknown[]) {
    let window = 1;
    let clock: MemClock | undefined;
    let secret = otplibGenerateSecret();
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (typeof arg === 'number') {
        window = arg;
      } else if (typeof arg === 'string') {
        secret = arg;
      } else if (typeof arg === 'object') {
        const o = arg as MemOptions & { now?: () => Date | number };
        if (typeof o.window === 'number') window = o.window;
        if (typeof o.secret === 'string') secret = o.secret;
        if (o.clock && typeof o.clock.now === 'function') clock = o.clock;
        else if (typeof (o as any).now === 'function')
          clock = o as MemClock;
      }
    }
    this.window = window;
    this.clock = clock ?? { now: () => Date.now() };
    this.secret = secret;
  }

  public generateSecret(): string {
    return this.secret;
  }

  public buildUri(params: {
    issuer: string;
    label: string;
    secret: string;
  }): string {
    return generateURI({
      issuer: params.issuer,
      label: params.label,
      secret: params.secret,
    });
  }

  public async verify(
    token: string,
    secret: string,
    options?: { window?: number; epoch?: number },
  ): Promise<boolean> {
    try {
      const window = options?.window ?? this.window;
      const epoch =
        options?.epoch ?? toSeconds(this.clock.now());
      const result = await otplibVerify({
        token: String(token ?? ''),
        secret,
        epochTolerance: window * 30,
        epoch,
      });
      return Boolean(result?.valid);
    } catch {
      return false;
    }
  }
}

export const MemoryTotpAdapter = TotpMemoryAdapter;