/**
 * @file Request OTP use case.
 */

import { Injectable } from '@nestjs/common';
import type { OtpPort } from '../../domain/ports/otp.port.js';
import type { OtpNotifierPort } from '../../domain/ports/otp-notifier.port.js';
import { OtpPurpose } from '../../domain/value-objects/otp-challenge.vo.js';

function isOtp(v: unknown): v is OtpPort {
  return !!v && typeof (v as { issue?: unknown }).issue === 'function';
}
function isNotifier(v: unknown): v is OtpNotifierPort {
  return !!v && typeof (v as { send?: unknown }).send === 'function';
}

@Injectable()
export class RequestOtpUseCase {
  private otp?: OtpPort;
  private notifier?: OtpNotifierPort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isOtp(arg)) this.otp = arg as OtpPort;
      else if (isNotifier(arg)) this.notifier = arg as OtpNotifierPort;
    }
  }

  private resolve(input: unknown): { subject: string; purpose: OtpPurpose } {
    const body = (input as any)?.dto ?? input;
    const purposeRaw = body?.purpose ?? (input as any)?.purpose;
    const purpose = Object.values(OtpPurpose).includes(purposeRaw)
      ? (purposeRaw as OtpPurpose)
      : OtpPurpose.Login;
    return {
      subject: String(body?.subject ?? body?.email ?? body?.destination ?? ''),
      purpose,
    };
  }

  public async execute(
    input: unknown,
  ): Promise<{ kind: 'requested'; status: 'requested'; type: 'requested' }> {
    const { subject, purpose } = this.resolve(input);
    if (subject) {
      try {
        const code = await this.otp!.issue(subject, purpose);
        await this.notifier?.send(subject, code, purpose);
      } catch {
        // swallow to avoid enumeration
      }
    }
    return { kind: 'requested', status: 'requested', type: 'requested' };
  }
}
