import { describe, expect, it, vi } from 'vitest';
import { AlertRouter } from './alert-router.js';
import type { Notifier } from '../domain/notifier.port.js';

const config = {
  enabled: true,
  channels: ['telegram', 'slack'] as const,
  dedupeWindowMs: 1000,
  severityByEvent: {
    'breaker.open': 'critical' as const,
    'lockout.triggered': 'warning' as const,
    default: 'info' as const,
  },
  emailLocale: 'en',
};

function okNotifier(channel: string): Notifier {
  return { send: vi.fn().mockResolvedValue({ ok: true, channel }) };
}

describe('AlertRouter', () => {
  it('routes to configured channels', async () => {
    const telegram = okNotifier('telegram');
    const slack = okNotifier('slack');
    const fallback = okNotifier('memory');
    const router = new AlertRouter({
      notifiers: { telegram, slack },
      fallback,
      config: { ...config, channels: ['telegram', 'slack'] },
      now: () => 100,
    });

    const results = await router.notify({
      type: 'breaker.open',
      title: 'Breaker opened',
      body: 'circuit opened',
    });

    expect(results).toHaveLength(2);
    expect(telegram.send).toHaveBeenCalledTimes(1);
    expect(slack.send).toHaveBeenCalledTimes(1);
    expect(fallback.send).not.toHaveBeenCalled();
  });

  it('deduplicates within window', async () => {
    const telegram = okNotifier('telegram');
    const router = new AlertRouter({
      notifiers: { telegram },
      fallback: okNotifier('memory'),
      config: { ...config, channels: ['telegram'] },
      now: () => 100,
    });

    await router.notify({ type: 'x', title: 'T', body: 'B' });
    const second = await router.notify({ type: 'x', title: 'T', body: 'B' });

    expect(second).toEqual([]);
    expect(telegram.send).toHaveBeenCalledTimes(1);
  });

  it('falls back when adapter fails without throwing', async () => {
    const broken: Notifier = {
      send: vi.fn().mockRejectedValue(new Error('boom')),
    };
    const fallback = okNotifier('memory');
    const router = new AlertRouter({
      notifiers: { telegram: broken },
      fallback,
      config: { ...config, channels: ['telegram'] },
      now: () => 100,
    });

    const results = await router.notify({
      type: 'lockout.triggered',
      title: 'Lockout',
      body: 'locked',
    });

    expect(results).toEqual([{ ok: true, channel: 'memory' }]);
    expect(fallback.send).toHaveBeenCalledTimes(1);
  });

  it('falls back when adapter returns non-ok result', async () => {
    const bad: Notifier = {
      send: vi
        .fn()
        .mockResolvedValue({ ok: false, channel: 'telegram', error: 'x' }),
    };
    const fallback = okNotifier('memory');
    const router = new AlertRouter({
      notifiers: { telegram: bad },
      fallback,
      config: { ...config, channels: ['telegram'] },
      now: () => 100,
    });

    const results = await router.notify({
      type: 'lockout.triggered',
      title: 'Lockout',
      body: 'locked',
    });
    expect(results).toEqual([{ ok: true, channel: 'memory' }]);
  });

  it('uses fallback when channel has no configured notifier', async () => {
    const fallback = okNotifier('memory');
    const router = new AlertRouter({
      notifiers: {},
      fallback,
      config: { ...config, channels: ['telegram'] },
      now: () => 100,
    });

    const results = await router.notify({
      type: 'unknown',
      title: 'T',
      body: 'B',
    });
    expect(results).toEqual([{ ok: true, channel: 'memory' }]);
  });

  it('returns normalized failure when fallback also throws', async () => {
    const broken: Notifier = {
      send: vi.fn().mockRejectedValue(new Error('boom')),
    };
    const fallback: Notifier = {
      send: vi.fn().mockRejectedValue(new Error('fallback boom')),
    };
    const router = new AlertRouter({
      notifiers: { telegram: broken },
      fallback,
      config: { ...config, channels: ['telegram'] },
      now: () => 100,
    });

    const results = await router.notify({ type: 'x', title: 'T', body: 'B' });
    expect(results).toEqual([
      {
        ok: false,
        channel: 'telegram',
        error: 'Alert delivery failed',
        retryable: false,
      },
    ]);
  });

  it('returns empty when disabled', async () => {
    const telegram = okNotifier('telegram');
    const router = new AlertRouter({
      notifiers: { telegram },
      fallback: okNotifier('memory'),
      config: { ...config, enabled: false, channels: ['telegram'] },
    });

    const results = await router.notify({ type: 'x', title: 'T', body: 'B' });
    expect(results).toEqual([]);
    expect(telegram.send).not.toHaveBeenCalled();
  });

  it('uses default severity and prunes old dedupe entries', async () => {
    let now = 0;
    const telegram = okNotifier('telegram');
    const router = new AlertRouter({
      notifiers: { telegram },
      fallback: okNotifier('memory'),
      config: { ...config, channels: ['telegram'], dedupeWindowMs: 10 },
      now: () => now,
    });

    await router.notify({ type: 'unmapped', title: 'A', body: 'B' });
    now = 20;
    await router.notify({ type: 'unmapped', title: 'A', body: 'B' });
    expect(telegram.send).toHaveBeenCalledTimes(2);
    const message = (telegram.send as any).mock.calls[0][0];
    expect(message.severity).toBe('info');
  });
});
