/**
 * @file In-memory notifier adapter (fallback/test).
 */

import type { AlertMessage } from '../domain/alert-message.js';
import type { Notifier, SendResult } from '../domain/notifier.port.js';

export class NotifierMemoryAdapter implements Notifier {
  public readonly messages: AlertMessage[] = [];
  public failNext = false;

  async send(message: AlertMessage): Promise<SendResult> {
    if (this.failNext) {
      this.failNext = false;
      return {
        ok: false,
        channel: 'memory',
        error: 'simulated failure',
        retryable: true,
      };
    }
    this.messages.push(message);
    return { ok: true, channel: 'memory', id: String(this.messages.length) };
  }
}
