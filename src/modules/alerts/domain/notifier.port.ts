/**
 * @file Notifier port and DI token.
 */

import type { PortToken } from '../../shared/ports/tokens.js';
import type { AlertMessage } from './alert-message.js';

export type SendResult =
  | { ok: true; channel: string; id?: string }
  | { ok: false; channel: string; error: string; retryable?: boolean };

export interface Notifier {
  send(message: AlertMessage): Promise<SendResult>;
}

export const NOTIFIER: PortToken<Notifier> = Symbol.for(
  'NOTIFIER',
) as PortToken<Notifier>;
