/**
 * @file Operator-email notifier adapter (queue-backed via mail producer).
 */

import type { AlertMessage } from '../domain/alert-message.js';
import type { Notifier, SendResult } from '../domain/notifier.port.js';

export interface MailAlertProducer {
  enqueueMail(message: {
    to: string;
    subject: string;
    text: string;
    template?: string;
    locale?: string;
    context?: Record<string, unknown>;
  }): Promise<{ id: string }>;
}

export interface AlertEmailConfig {
  enabled: boolean;
  to?: string;
  locale: string;
}

function subjectFor(message: AlertMessage): string {
  return `[${message.severity.toUpperCase()}] ${message.title}`;
}

function renderPlainText(message: AlertMessage): string {
  return `${subjectFor(message)}\n\n${message.body}\n`;
}

export class NotifierEmailAdapter implements Notifier {
  public failNext = false;

  constructor(
    private readonly mailProducer: MailAlertProducer,
    private readonly config: AlertEmailConfig,
  ) {}

  async send(message: AlertMessage): Promise<SendResult> {
    if (this.failNext) {
      this.failNext = false;
      return {
        ok: false,
        channel: 'email',
        error: 'simulated failure',
        retryable: true,
      };
    }

    const to = message.target ?? this.config.to;
    if (!to) {
      return {
        ok: false,
        channel: 'email',
        error: 'Email notifier is not configured',
        retryable: false,
      };
    }

    try {
      const job = await this.mailProducer.enqueueMail({
        to,
        subject: subjectFor(message),
        text: renderPlainText(message),
        template: 'alert-email',
        locale: this.config.locale,
        context: {
          severity: message.severity,
          title: message.title,
          body: message.body,
        },
      });
      return { ok: true, channel: 'email', id: job.id };
    } catch {
      return {
        ok: false,
        channel: 'email',
        error: 'Email delivery failed',
        retryable: true,
      };
    }
  }
}
