/**
 * @file Shared notifier conformance harness.
 */

import { expect, it } from 'vitest';
import { AlertMessage } from '../domain/alert-message.js';
import type { Notifier, SendResult } from '../domain/notifier.port.js';

export interface NotifierHarnessContext {
  create: () => Promise<Notifier> | Notifier;
  cleanup?: () => Promise<void> | void;
}

export function runNotifierConformance(
  name: string,
  ctx: NotifierHarnessContext,
): void {
  it(`${name}: sends an alert message and returns a normalized success result`, async () => {
    const notifier = await ctx.create();
    const message = new AlertMessage({
      severity: 'warning',
      title: 'Breaker opened',
      body: 'Circuit breaker transitioned to OPEN for route /health',
      target: 'ops',
    });

    const result = await notifier.send(message);

    expect(result.ok).toBe(true);
    expect(result.channel.length).toBeGreaterThan(0);
    if (result.ok && result.id !== undefined) {
      expect(result.id.length).toBeGreaterThan(0);
    }
    await ctx.cleanup?.();
  });

  it(`${name}: preserves message invariants (no mutation/empty fields)`, async () => {
    const notifier = await ctx.create();
    const message = new AlertMessage({
      severity: 'error',
      title: 'Lockout triggered',
      body: 'Account lockout policy threshold reached',
    });

    const before = {
      severity: message.severity,
      title: message.title,
      body: message.body,
      target: message.target,
    };
    const result = await notifier.send(message);

    expect(message).toMatchObject(before);
    expect(isSendResult(result)).toBe(true);
    expect(isSendResult(null)).toBe(false);
    expect(isSendResult({ ok: 'nope' })).toBe(false);
    await ctx.cleanup?.();
  });

  it(`${name}: returns a normalized failure result when delivery fails`, async () => {
    const notifier = await ctx.create();
    const maybeFailing = notifier as Notifier & { failNext?: boolean };
    expect(typeof maybeFailing.failNext).toBe('boolean');

    maybeFailing.failNext = true;
    const result = await notifier.send(
      new AlertMessage({
        severity: 'critical',
        title: 'Delivery failed',
        body: 'Synthetic failure',
      }),
    );

    expect(result.ok).toBe(false);
    expect(isSendResult(result)).toBe(true);
    if (!result.ok) {
      expect(result.channel.length).toBeGreaterThan(0);
      expect(result.error.length).toBeGreaterThan(0);
    }
    await ctx.cleanup?.();
  });
}

function isSendResult(value: unknown): value is SendResult {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  if (r.ok === true) return typeof r.channel === 'string';
  if (r.ok === false) {
    return typeof r.channel === 'string' && typeof r.error === 'string';
  }
  return false;
}
