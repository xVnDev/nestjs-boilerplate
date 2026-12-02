/**
 * @file Verify OTP use case.
 */

import { Injectable } from '@nestjs/common';
import type { OtpPort } from '../../domain/ports/otp.port.js';
import { OtpPurpose } from '../../domain/value-objects/otp-challenge.vo.js';
import {
  hashAuditIdentifier,
  isAuditEmitter,
  type AuditEmitterLike,
} from '../audit.emitter.js';

function isOtp(v: unknown): v is OtpPort {
  return !!v && typeof (v as { verify?: unknown }).verify === 'function';
}

@Injectable()
export class VerifyOtpUseCase {
  private otp?: OtpPort;
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isOtp(arg)) this.otp = arg as OtpPort;
      else if (isAuditEmitter(arg)) this.audit = arg;
    }
  }

  private resolve(input: unknown): {
    code: string;
    subject: string;
    purpose: OtpPurpose;
  } {
    const body = (input as any)?.dto ?? input;
    const purposeRaw = body?.purpose ?? (input as any)?.purpose;
    const purpose = Object.values(OtpPurpose).includes(purposeRaw)
      ? (purposeRaw as OtpPurpose)
      : OtpPurpose.Login;
    return {
      code: String(body?.code ?? body?.token ?? ''),
      subject: String(body?.subject ?? body?.email ?? body?.destination ?? ''),
      purpose,
    };
  }

  public async execute(input: unknown): Promise<{
    kind: 'valid' | 'invalid';
    status: 'valid' | 'invalid';
    type: 'valid' | 'invalid';
  }> {
    const { code, subject, purpose } = this.resolve(input);
    const ok = await this.otp!.verify(code, subject, purpose);
    await this.audit?.emit({
      actorId: hashAuditIdentifier(subject),
      action: 'security.otp.verify',
      target: purpose,
      outcome: ok ? 'success' : 'failure',
      metadata: {},
    });
    return ok
      ? { kind: 'valid', status: 'valid', type: 'valid' }
      : { kind: 'invalid', status: 'invalid', type: 'invalid' };
  }
}
