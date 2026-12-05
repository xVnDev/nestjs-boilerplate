/**
 * @file Conformance + unit spec for Telegram notifier adapter.
 */

import { describe, expect, it, vi } from 'vitest';
import { AlertMessage } from '../domain/alert-message.js';
import {
  NotifierTelegramAdapter,
  formatTelegramAlert,
} from './notifier-telegram.adapter.js';
import { runNotifierConformance } from './notifier.conformance-harness.js';

const config = {
  enabled: true,
  botToken: 'bot-token-secret',
  chatId: 'chat-1',
  apiBaseUrl: 'https://telegram.example',
  timeoutMs: 1000,
};

describe('NotifierTelegramAdapter', () => {
  runNotifierConformance('telegram', {
    create: () =>
      new NotifierTelegramAdapter(
        {
          post: vi
            .fn()
            .mockResolvedValue({ ok: true, result: { message_id: 7 } }),
        } as any,
        config,
      ),
  });

  it('posts escaped payload to configured endpoint', async () => {
    const post = vi
      .fn()
      .mockResolvedValue({ ok: true, result: { message_id: 9 } });
    const adapter = new NotifierTelegramAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({
        severity: 'warning',
        title: 'Hello <ops>',
        body: 'A & B',
      }),
    );

    expect(result).toEqual({ ok: true, channel: 'telegram', id: '9' });
    expect(post).toHaveBeenCalledWith(
      'https://telegram.example/botbot-token-secret/sendMessage',
      expect.objectContaining({
        chat_id: 'chat-1',
        parse_mode: 'HTML',
        text: expect.stringContaining('&lt;ops&gt;'),
      }),
      { timeoutMs: 1000 },
    );
    expect(String(post.mock.calls[0]?.[1]?.text)).toContain('&amp; B');
  });

  it('maps HTTP failures without leaking token', async () => {
    const post = vi
      .fn()
      .mockRejectedValue(new Error('401 with bot-token-secret'));
    const adapter = new NotifierTelegramAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'error', title: 'T', body: 'B' }),
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('Telegram delivery failed');
      expect(result.error).not.toContain('bot-token-secret');
    }
  });

  it('returns config error when not configured', async () => {
    const post = vi.fn();
    const adapter = new NotifierTelegramAdapter({ post } as any, {
      ...config,
      botToken: undefined,
    });

    const result = await adapter.send(
      new AlertMessage({ severity: 'info', title: 'T', body: 'B' }),
    );

    expect(result).toEqual({
      ok: false,
      channel: 'telegram',
      error: 'Telegram notifier is not configured',
      retryable: false,
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('returns API-rejected result without leaking details', async () => {
    const post = vi.fn().mockResolvedValue({ ok: false });
    const adapter = new NotifierTelegramAdapter({ post } as any, config);

    const result = await adapter.send(
      new AlertMessage({ severity: 'error', title: 'T', body: 'B' }),
    );

    expect(result).toEqual({
      ok: false,
      channel: 'telegram',
      error: 'Telegram API rejected message',
      retryable: true,
    });
  });

  it('truncates overlong messages', () => {
    const text = formatTelegramAlert(
      new AlertMessage({
        severity: 'info',
        title: 'T',
        body: 'x'.repeat(5000),
      }),
    );
    expect(text.length).toBeLessThanOrEqual(4096);
  });
});
