/**
 * @file Telegram notifier adapter.
 */

import type { HttpClientPort } from '../../shared/ports/http-client.port.js';
import type { TelegramConfig } from '../../../common/config/telegram.config.js';
import type { AlertMessage } from '../domain/alert-message.js';
import type { Notifier, SendResult } from '../domain/notifier.port.js';

const MAX_TELEGRAM_TEXT = 4096;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatTelegramAlert(message: AlertMessage): string {
  const text = `<b>[${escapeHtml(message.severity.toUpperCase())}] ${escapeHtml(message.title)}</b>\n${escapeHtml(message.body)}`;
  return text.length > MAX_TELEGRAM_TEXT
    ? `${text.slice(0, MAX_TELEGRAM_TEXT - 1)}…`
    : text;
}

export class NotifierTelegramAdapter implements Notifier {
  public failNext = false;

  constructor(
    private readonly http: HttpClientPort,
    private readonly config: TelegramConfig,
  ) {}

  async send(message: AlertMessage): Promise<SendResult> {
    if (this.failNext) {
      this.failNext = false;
      return {
        ok: false,
        channel: 'telegram',
        error: 'simulated failure',
        retryable: true,
      };
    }

    const token = this.config.botToken;
    const chatId = message.target ?? this.config.chatId;
    if (!token || !chatId) {
      return {
        ok: false,
        channel: 'telegram',
        error: 'Telegram notifier is not configured',
        retryable: false,
      };
    }

    const url = `${this.config.apiBaseUrl}/bot${encodeURIComponent(token)}/sendMessage`;
    try {
      const response = await this.http.post<{
        ok?: boolean;
        result?: { message_id?: number };
      }>(
        url,
        {
          chat_id: chatId,
          text: formatTelegramAlert(message),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        },
        { timeoutMs: this.config.timeoutMs },
      );

      if (response?.ok === false) {
        return {
          ok: false,
          channel: 'telegram',
          error: 'Telegram API rejected message',
          retryable: true,
        };
      }

      const id = response?.result?.message_id;
      return {
        ok: true,
        channel: 'telegram',
        id: id !== undefined ? String(id) : undefined,
      };
    } catch {
      // Never leak token/URL details.
      return {
        ok: false,
        channel: 'telegram',
        error: 'Telegram delivery failed',
        retryable: true,
      };
    }
  }
}
