/**
 * @file Conformance + unit spec for Slack notifier adapter.
 */

import { describe, expect, it, vi } from 'vitest';
import { AlertMessage } from '../domain/alert-message.js';
import {
  NotifierSlackAdapter,
  formatSlackPayload,
} from './notifier-slack.adapter.js';
import { runNotifierConformance } from './notifier.conformance-harness.js';

const config = {
  enabled: true,
  webhookUrl: 'https://hooks.slack.test/services/secret',
  timeoutMs: 1000,
};

describe('NotifierSlackAdapter', () => {
  runNotifierConformance('slack', {
    create: () =>
      new NotifierSlackAdapter(
        { post: vi.fn().mockResolvedValue('ok') } as any,
        config,
      ),
  });

  it('maps severity to color and truncates body', () => {
    const payload = formatSlackPayload(
      new AlertMessage({
        severity: 'critical',
        title: 'DB down',
        body: 'x'.repeat(4000),
      }),
    );

    expect(payload.attachments[0].color).toBe('#8E0000');
    expect(payload.attachments[0].text.length).toBeLessThanOrEqual(3000);
  });

  it('posts payload to configured webhook', async () => {
    const post = vi.fn().mockResolvedValue('ok');
    const adapter = new NotifierSlackAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'warning', title: 'Warn', body: 'Body' }),
    );

    expect(result).toEqual({ ok: true, channel: 'slack' });
    expect(post).toHaveBeenCalledWith(
      config.webhookUrl,
      expect.objectContaining({ text: '[WARNING] Warn' }),
      expect.objectContaining({ timeoutMs: 1000 }),
    );
  });

  it('returns normalized failure without leaking webhook', async () => {
    const post = vi
      .fn()
      .mockRejectedValue(new Error(`bad ${config.webhookUrl}`));
    const adapter = new NotifierSlackAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'error', title: 'T', body: 'B' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('Slack delivery failed');
      expect(result.error).not.toContain('hooks.slack.test');
    }
  });

  it('returns config error when not configured', async () => {
    const post = vi.fn();
    const adapter = new NotifierSlackAdapter({ post } as any, {
      ...config,
      webhookUrl: undefined,
    });

    const result = await adapter.send(
      new AlertMessage({ severity: 'info', title: 'T', body: 'B' }),
    );

    expect(result).toEqual({
      ok: false,
      channel: 'slack',
      error: 'Slack notifier is not configured',
      retryable: false,
    });
    expect(post).not.toHaveBeenCalled();
  });
});
