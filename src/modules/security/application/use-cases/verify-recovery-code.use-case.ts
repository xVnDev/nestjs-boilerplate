/**
 * @file Verify recovery code use case.
 */

import { Injectable } from '@nestjs/common';
import type { RecoveryCodePort } from '../../domain/ports/recovery-code.port.js';
import {
  hashAuditIdentifier,
  isAuditEmitter,
  type AuditEmitterLike,
} from '../audit.emitter.js';

function isPort(v: unknown): v is RecoveryCodePort {
  return !!v && typeof (v as { consume?: unknown }).consume === 'function';
}

@Injectable()
export class VerifyRecoveryCodeUseCase {
  private port?: RecoveryCodePort;
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isPort(arg)) this.port = arg as RecoveryCodePort;
      else if (isAuditEmitter(arg)) this.audit = arg;
    }
  }

  public async execute(input: unknown): Promise<{
    kind: 'consumed' | 'invalid';
    status: 'consumed' | 'invalid';
    type: 'consumed' | 'invalid';
    userId?: string;
  }> {
    const userId = String(
      (input as any)?.userId ?? (input as any)?.dto?.userId ?? '',
    );
    const code = String(
      (input as any)?.code ??
        (input as any)?.dto?.code ??
        (input as any)?.recoveryCode ??
        (input as any)?.dto?.recoveryCode ??
        (input as any)?.token ??
        (input as any)?.dto?.token ??
        '',
    );
    const actor = userId || hashAuditIdentifier(code);
    if (!userId || !code) {
      await this.audit?.emit({
        actorId: actor,
        action: 'security.recovery-code.verify',
        target: actor,
        outcome: 'failure',
        metadata: { reason: 'missingInput' },
      });
      return { kind: 'invalid', status: 'invalid', type: 'invalid' };
    }
    const ok = await this.port!.consume(code, userId);
    if (!ok) {
      await this.audit?.emit({
        actorId: actor,
        action: 'security.recovery-code.verify',
        target: actor,
        outcome: 'failure',
        metadata: { reason: 'invalidCode' },
      });
      return { kind: 'invalid', status: 'invalid', type: 'invalid' };
    }
    await this.audit?.emit({
      actorId: actor,
      action: 'security.recovery-code.verify',
      target: actor,
      outcome: 'success',
      metadata: {},
    });
    return { kind: 'consumed', status: 'consumed', type: 'consumed', userId };
  }
}
