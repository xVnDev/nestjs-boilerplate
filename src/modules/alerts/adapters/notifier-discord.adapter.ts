/**
 * @file Discord notifier adapter (incoming webhook).
 */

import type { HttpClientPort } from '../../shared/ports/http-client.port.js';
import type { DiscordConfig } from '../../../common/config/discord.config.js';
import type { AlertMessage, AlertSeverity } from '../domain/alert-message.js';
import type { Notifier, SendResult } from '../domain/notifier.port.js';

const MAX_TITLE = 256;
const MAX_BODY = 4000; // Discord embed description max is 4096

const SEVERITY_COLOR: Record<AlertSeverity, number> = {
  info: 0x439fe0,
  warning: 0xffb347,
  error: 0xe74c3c,
  critical: 0x8e0000,
};

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

export function formatDiscordPayload(message: AlertMessage): {
  embeds: Array<{ title: string; description: string; color: number }>;
} {
  return {
    embeds: [
      {
        title: truncate(
          `[${message.severity.toUpperCase()}] ${message.title}`,
          MAX_TITLE,
        ),
        description: truncate(message.body, MAX_BODY),
        color: SEVERITY_COLOR[message.severity],
      },
    ],
  };
}

export class NotifierDiscordAdapter implements Notifier {
  public failNext = false;

  constructor(
    private readonly http: HttpClientPort,
    private readonly config: DiscordConfig,
  ) {}

  async send(message: AlertMessage): Promise<SendResult> {
    if (this.failNext) {
      this.failNext = false;
      return {
        ok: false,
        channel: 'discord',
        error: 'simulated failure',
        retryable: true,
      };
    }

    const webhookUrl = this.config.webhookUrl;
    if (!webhookUrl) {
      return {
        ok: false,
        channel: 'discord',
        error: 'Discord notifier is not configured',
        retryable: false,
      };
    }

    try {
      await this.http.post(webhookUrl, formatDiscordPayload(message), {
        timeoutMs: this.config.timeoutMs,
        headers: { 'content-type': 'application/json' },
      });
      return { ok: true, channel: 'discord' };
    } catch {
      return {
        ok: false,
        channel: 'discord',
        error: 'Discord delivery failed',
        retryable: true,
      };
    }
  }
}
