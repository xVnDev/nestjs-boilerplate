/**
 * @file Enroll TOTP use case.
 */

import { Injectable } from '@nestjs/common';
import type { TotpPort } from '../../domain/ports/totp.port.js';
import type { TotpSecretStorePort } from '../../domain/ports/totp-secret-store.port.js';
import type { RecoveryCodePort } from '../../domain/ports/recovery-code.port.js';
import { TotpEnrollment } from '../../domain/entities/totp-enrollment.entity.js';
import { isAuditEmitter, type AuditEmitterLike } from '../audit.emitter.js';

function isTotp(v: unknown): v is TotpPort {
  return (
    !!v &&
    typeof (v as { generateSecret?: unknown }).generateSecret === 'function' &&
    typeof (v as { buildUri?: unknown }).buildUri === 'function'
  );
}
function isStore(v: unknown): v is TotpSecretStorePort {
  return (
    !!v &&
    typeof (v as { save?: unknown }).save === 'function' &&
    typeof (v as { findByUser?: unknown }).findByUser === 'function'
  );
}

@Injectable()
export class EnrollTotpUseCase {
  private totp?: TotpPort;
  private store?: TotpSecretStorePort;
  private recovery?: RecoveryCodePort;
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isTotp(arg)) this.totp = arg as TotpPort;
      else if (isStore(arg)) this.store = arg as TotpSecretStorePort;
      else if (
        arg &&
        typeof (arg as { issue?: unknown }).issue === 'function' &&
        typeof (arg as { consume?: unknown }).consume === 'function'
      )
        this.recovery = arg as RecoveryCodePort;
      else if (isAuditEmitter(arg)) this.audit = arg;
    }
  }

  private resolveUserId(input: unknown): string {
    return String(
      (input as any)?.userId ??
        (input as any)?.dto?.userId ??
        (input as any)?.id ??
        '',
    );
  }

  public async execute(input: unknown): Promise<{
    kind: 'enrolled';
    status: 'enrolled';
    type: 'enrolled';
    userId: string;
    secret: string;
    uri: string;
    otpauthUrl: string;
    requiresConfirmation: boolean;
    recoveryCodes: string[];
  }> {
    const userId = this.resolveUserId(input);
    const secret = this.totp!.generateSecret();
    const uri = this.totp!.buildUri({
      issuer: 'nestjs-ddd',
      label: userId,
      secret,
    });
    const enrollment = TotpEnrollment.create(userId, secret);
    await this.store!.save(enrollment);
    const recoveryCodes = this.recovery
      ? await this.recovery.issue(userId, 10)
      : [];
    await this.audit?.emit({
      actorId: userId,
      action: 'security.totp.enroll',
      target: userId,
      outcome: 'success',
      metadata: { requiresConfirmation: true },
    });
    return {
      kind: 'enrolled',
      status: 'enrolled',
      type: 'enrolled',
      userId,
      secret,
      uri,
      otpauthUrl: uri,
      requiresConfirmation: true,
      recoveryCodes,
    };
  }
}
