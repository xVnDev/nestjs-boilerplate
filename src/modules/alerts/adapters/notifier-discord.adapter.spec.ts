/**
 * @file Conformance + unit spec for Discord notifier adapter.
 */

import { describe, expect, it, vi } from 'vitest';
import { AlertMessage } from '../domain/alert-message.js';
import {
  NotifierDiscordAdapter,
  formatDiscordPayload,
} from './notifier-discord.adapter.js';
import { runNotifierConformance } from './notifier.conformance-harness.js';

const config = {
  enabled: true,
  webhookUrl: 'https://discord.test/api/webhooks/secret',
  timeoutMs: 1000,
};

describe('NotifierDiscordAdapter', () => {
  runNotifierConformance('discord', {
    create: () =>
      new NotifierDiscordAdapter(
        { post: vi.fn().mockResolvedValue(undefined) } as any,
        config,
      ),
  });

  it('maps severity to embed color and truncates fields', () => {
    const payload = formatDiscordPayload(
      new AlertMessage({
        severity: 'critical',
        title: 'T'.repeat(300),
        body: 'B'.repeat(5000),
      }),
    );

    expect(payload.embeds[0].color).toBe(0x8e0000);
    expect(payload.embeds[0].title.length).toBeLessThanOrEqual(256);
    expect(payload.embeds[0].description.length).toBeLessThanOrEqual(4000);
  });

  it('posts embed payload to configured webhook', async () => {
    const post = vi.fn().mockResolvedValue(undefined);
    const adapter = new NotifierDiscordAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'warning', title: 'Warn', body: 'Body' }),
    );

    expect(result).toEqual({ ok: true, channel: 'discord' });
    expect(post).toHaveBeenCalledWith(
      config.webhookUrl,
      expect.objectContaining({
        embeds: [
          expect.objectContaining({
            title: '[WARNING] Warn',
            description: 'Body',
          }),
        ],
      }),
      expect.objectContaining({ timeoutMs: 1000 }),
    );
  });

  it('returns normalized failure without leaking webhook', async () => {
    const post = vi
      .fn()
      .mockRejectedValue(new Error(`bad ${config.webhookUrl}`));
    const adapter = new NotifierDiscordAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'error', title: 'T', body: 'B' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('Discord delivery failed');
      expect(result.error).not.toContain('discord.test');
      expect(result.error).not.toContain('secret');
    }
  });

  it('returns config error when not configured', async () => {
    const post = vi.fn();
    const adapter = new NotifierDiscordAdapter({ post } as any, {
      ...config,
      webhookUrl: undefined,
    });

    const result = await adapter.send(
      new AlertMessage({ severity: 'info', title: 'T', body: 'B' }),
    );

    expect(result).toEqual({
      ok: false,
      channel: 'discord',
      error: 'Discord notifier is not configured',
      retryable: false,
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('does not include PII fields in payload', () => {
    const payload = formatDiscordPayload(
      new AlertMessage({
        severity: 'info',
        title: 'Alert',
        body: 'system event',
      }),
    );
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('email');
    expect(serialized).not.toContain('password');
    expect(serialized).not.toContain('token');
  });
});
