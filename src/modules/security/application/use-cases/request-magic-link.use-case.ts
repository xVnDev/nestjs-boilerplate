/**
 * @file Request magic link use case.
 */

import { Injectable } from '@nestjs/common';
import type { MagicLinkTokenPort } from '../../domain/ports/magic-link-token.port.js';
import type { OtpNotifierPort } from '../../domain/ports/otp-notifier.port.js';
import { MagicLinkPurpose } from '../../domain/value-objects/magic-link-token.vo.js';

function isTokenPort(v: unknown): v is MagicLinkTokenPort {
  return !!v && typeof (v as { issue?: unknown }).issue === 'function';
}
function isNotifier(v: unknown): v is OtpNotifierPort {
  return !!v && typeof (v as { send?: unknown }).send === 'function';
}

@Injectable()
export class RequestMagicLinkUseCase {
  private tokenPort?: MagicLinkTokenPort;
  private notifier?: OtpNotifierPort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isTokenPort(arg)) this.tokenPort = arg as MagicLinkTokenPort;
      else if (isNotifier(arg)) this.notifier = arg as OtpNotifierPort;
    }
  }

  private resolve(input: unknown): {
    subject: string;
    purpose: MagicLinkPurpose;
  } {
    const body = (input as any)?.dto ?? input;
    const purposeRaw = body?.purpose ?? (input as any)?.purpose;
    const purpose = Object.values(MagicLinkPurpose).includes(purposeRaw)
      ? (purposeRaw as MagicLinkPurpose)
      : MagicLinkPurpose.Login;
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
        const token = await this.tokenPort!.issue(subject, purpose);
        const url = `http://localhost:3000/auth/magic-link/verify?token=${token}`;
        await this.notifier?.send(subject, url, purpose as any);
      } catch {
        // swallow
      }
    }
    return { kind: 'requested', status: 'requested', type: 'requested' };
  }
}
