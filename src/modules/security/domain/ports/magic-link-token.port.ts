/**
 * @file Magic link token port.
 */

import { MagicLinkToken } from '../value-objects/magic-link-token.vo.js';

export interface MagicLinkTokenPort {
  issue(subject: string, purpose: MagicLinkToken['purpose']): Promise<string>;
  find(token: string): Promise<MagicLinkToken | null>;
  consume(token: string): Promise<MagicLinkToken | null>;
}

export const MAGIC_LINK_TOKEN = Symbol.for('MAGIC_LINK_TOKEN') as any;
