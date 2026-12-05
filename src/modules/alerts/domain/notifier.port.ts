/**
 * @file Notifier port and DI token.
 */

import type { AlertMessage } from './alert-message.js';

export type SendResult =
  | { ok: true; channel: string; id?: string }
  | { ok: false; channel: string; error: string; retryable?: boolean };

export interface Notifier {
  send(message: AlertMessage): Promise<SendResult>;
}

export const NOTIFIER = Symbol.for('NOTIFIER');
