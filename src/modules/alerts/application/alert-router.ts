/**
 * @file Alert router: maps events to notifier channels with dedupe/fallback.
 */

import type { Notifier, SendResult } from '../domain/notifier.port.js';
import { AlertMessage, type AlertSeverity } from '../domain/alert-message.js';
import type {
  AlertsConfig,
  AlertChannel,
} from '../../../common/config/alerts.config.js';

export interface AlertEvent {
  type: string;
  title: string;
  body: string;
  severity?: AlertSeverity;
  target?: string;
  dedupeKey?: string;
}

export interface AlertRouterDeps {
  notifiers: Partial<Record<AlertChannel, Notifier>>;
  fallback: Notifier;
  config: AlertsConfig;
  now?: () => number;
}

export class AlertRouter {
  private readonly now: () => number;
  private readonly sentAt = new Map<string, number>();

  constructor(private readonly deps: AlertRouterDeps) {
    this.now = deps.now ?? Date.now;
  }

  async notify(event: AlertEvent): Promise<SendResult[]> {
    if (!this.deps.config.enabled) return [];

    const dedupeKey = event.dedupeKey ?? `${event.type}:${event.title}`;
    const now = this.now();
    const last = this.sentAt.get(dedupeKey);
    if (last !== undefined && now - last < this.deps.config.dedupeWindowMs) {
      return [];
    }

    const severity =
      event.severity ??
      this.deps.config.severityByEvent[event.type] ??
      this.deps.config.severityByEvent.default ??
      'info';
    const message = new AlertMessage({
      severity,
      title: event.title,
      body: event.body,
      target: event.target,
    });

    const results: SendResult[] = [];
    for (const channel of this.deps.config.channels) {
      const notifier = this.deps.notifiers[channel];
      if (!notifier) {
        const fallbackResult = await this.safeSend(
          this.deps.fallback,
          message,
          channel,
        );
        results.push(fallbackResult);
        continue;
      }

      const result = await this.safeSend(notifier, message, channel);
      if (result.ok) {
        results.push(result);
        continue;
      }

      const fallbackResult = await this.safeSend(
        this.deps.fallback,
        message,
        channel,
      );
      if (fallbackResult.ok) {
        results.push(fallbackResult);
      } else {
        // Never throw into request flow; report normalized failure.
        results.push({
          ok: false,
          channel,
          error: 'Alert delivery failed',
          retryable: false,
        });
      }
    }

    this.prune(now);
    this.sentAt.set(dedupeKey, now);
    return results;
  }

  private prune(now: number): void {
    for (const [key, at] of this.sentAt.entries()) {
      if (now - at >= this.deps.config.dedupeWindowMs) this.sentAt.delete(key);
    }
  }

  private async safeSend(
    notifier: Notifier,
    message: AlertMessage,
    channel: AlertChannel,
  ): Promise<SendResult> {
    try {
      return await notifier.send(message);
    } catch {
      return {
        ok: false,
        channel,
        error: 'Alert delivery failed',
        retryable: false,
      };
    }
  }
}
