/**
 * @file Verify magic link use case.
 */

import { Injectable } from '@nestjs/common';
import type { MagicLinkTokenPort } from '../../domain/ports/magic-link-token.port.js';
import { MagicLinkToken } from '../../domain/value-objects/magic-link-token.vo.js';

function isPort(v: unknown): v is MagicLinkTokenPort {
  return !!v && typeof (v as { consume?: unknown }).consume === 'function';
}

@Injectable()
export class VerifyMagicLinkUseCase {
  private port?: MagicLinkTokenPort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isPort(arg)) this.port = arg as MagicLinkTokenPort;
    }
  }

  public async execute(input: unknown): Promise<{
    kind: 'valid' | 'invalid';
    status: 'valid' | 'invalid';
    type: 'valid' | 'invalid';
    subject?: string;
  }> {
    const token = String((input as any)?.token ?? (input as any)?.dto?.token ?? '');
    const consumed = await this.port!.consume(token);
    if (!consumed) {
      return { kind: 'invalid', status: 'invalid', type: 'invalid' };
    }
    return { kind: 'valid', status: 'valid', type: 'valid', subject: consumed.subject };
  }
}