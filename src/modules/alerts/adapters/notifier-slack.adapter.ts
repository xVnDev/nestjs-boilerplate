/**
 * @file Slack notifier adapter (incoming webhook).
 */

import type { HttpClientPort } from '../../shared/ports/http-client.port.js';
import type { SlackConfig } from '../../../common/config/slack.config.js';
import type { AlertMessage, AlertSeverity } from '../domain/alert-message.js';
import type { Notifier, SendResult } from '../domain/notifier.port.js';

const MAX_SLACK_BODY = 3000;

const SEVERITY_COLOR: Record<AlertSeverity, string> = {
  info: '#439FE0',
  warning: '#FFB347',
  error: '#E74C3C',
  critical: '#8E0000',
};

export function formatSlackPayload(message: AlertMessage): {
  text: string;
  attachments: Array<{ color: string; title: string; text: string }>;
} {
  const body =
    message.body.length > MAX_SLACK_BODY
      ? `${message.body.slice(0, MAX_SLACK_BODY - 1)}…`
      : message.body;
  return {
    text: `[${message.severity.toUpperCase()}] ${message.title}`,
    attachments: [
      {
        color: SEVERITY_COLOR[message.severity],
        title: message.title,
        text: body,
      },
    ],
  };
}

export class NotifierSlackAdapter implements Notifier {
  public failNext = false;

  constructor(
    private readonly http: HttpClientPort,
    private readonly config: SlackConfig,
  ) {}

  async send(message: AlertMessage): Promise<SendResult> {
    if (this.failNext) {
      this.failNext = false;
      return {
        ok: false,
        channel: 'slack',
        error: 'simulated failure',
        retryable: true,
      };
    }

    const webhookUrl = this.config.webhookUrl;
    if (!webhookUrl) {
      return {
        ok: false,
        channel: 'slack',
        error: 'Slack notifier is not configured',
        retryable: false,
      };
    }

    try {
      await this.http.post(webhookUrl, formatSlackPayload(message), {
        timeoutMs: this.config.timeoutMs,
        headers: { 'content-type': 'application/json' },
      });
      return { ok: true, channel: 'slack' };
    } catch {
      return {
        ok: false,
        channel: 'slack',
        error: 'Slack delivery failed',
        retryable: true,
      };
    }
  }
}
