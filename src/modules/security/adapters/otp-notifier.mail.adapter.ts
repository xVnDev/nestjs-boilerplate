/**
 * @file Mail-backed OTP notifier adapter.
 */

import type { OtpNotifierPort } from '../domain/ports/otp-notifier.port.js';
import type { MailPort } from '../../shared/ports/mail.port.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

export class OtpNotifierMailAdapter implements OtpNotifierPort {
  public constructor(private readonly mail: MailPort) {}

  public async send(
    destination: string,
    code: string,
    purpose: OtpPurpose,
  ): Promise<void> {
    await this.mail.send({
      to: destination,
      subject: `Your ${purpose} code`,
      text: `Your one-time code is ${code}`,
      html: `<p>Your one-time code is <strong>${code}</strong></p>`,
    });
  }
}
