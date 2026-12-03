/**
 * @file Toggle TOTP use case.
 */

import { Injectable } from '@nestjs/common';
import type { TotpPort } from '../../domain/ports/totp.port.js';
import type { TotpSecretStorePort } from '../../domain/ports/totp-secret-store.port.js';
import { isAuditEmitter, type AuditEmitterLike } from '../audit.emitter.js';

function isTotp(v: unknown): v is TotpPort {
  return !!v && typeof (v as { verify?: unknown }).verify === 'function';
}
function isStore(v: unknown): v is TotpSecretStorePort {
  return (
    !!v && typeof (v as { findByUser?: unknown }).findByUser === 'function'
  );
}

@Injectable()
export class ToggleTotpUseCase {
  private totp?: TotpPort;
  private store?: TotpSecretStorePort;
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isTotp(arg) && !isStore(arg)) this.totp = arg as TotpPort;
      else if (isStore(arg)) this.store = arg as TotpSecretStorePort;
      else if (isAuditEmitter(arg)) this.audit = arg;
    }
  }

  private resolve(input: unknown): { userId: string; token: string } {
    const body = (input as any)?.dto ?? input;
    return {
      userId: String(
        (input as any)?.userId ?? body?.userId ?? (input as any)?.id ?? '',
      ),
      token: String(body?.token ?? body?.code ?? (input as any)?.token ?? ''),
    };
  }

  public async execute(input: unknown): Promise<{
    kind: 'toggled' | 'invalidCode' | 'notEnrolled';
    status: 'toggled' | 'invalidCode' | 'notEnrolled';
    type: 'toggled' | 'invalidCode' | 'notEnrolled';
    enabled?: boolean;
  }> {
    const { userId, token } = this.resolve(input);
    const enrollment = await this.store!.findByUser(userId);
    if (!enrollment) {
      await this.audit?.emit({
        actorId: userId,
        action: 'security.totp.toggle',
        target: userId,
        outcome: 'denied',
        metadata: { reason: 'notEnrolled' },
      });
      return {
        kind: 'notEnrolled',
        status: 'notEnrolled',
        type: 'notEnrolled',
      };
    }
    const valid = await this.totp!.verify(token, enrollment.secret);
    if (!valid) {
      await this.audit?.emit({
        actorId: userId,
        action: 'security.totp.toggle',
        target: userId,
        outcome: 'failure',
        metadata: { reason: 'invalidCode' },
      });
      return {
        kind: 'invalidCode',
        status: 'invalidCode',
        type: 'invalidCode',
      };
    }
    if (enrollment.enabled) enrollment.disable();
    else enrollment.enable();
    await this.store!.save(enrollment);
    await this.audit?.emit({
      actorId: userId,
      action: 'security.totp.toggle',
      target: userId,
      outcome: 'success',
      metadata: { enabled: enrollment.enabled },
    });
    return {
      kind: 'toggled',
      status: 'toggled',
      type: 'toggled',
      enabled: enrollment.enabled,
    };
  }
}
