/**
 * @file Magic link token value object.
 */

export enum MagicLinkPurpose {
  Login = 'login',
  VerifyEmail = 'verify-email',
}

export class MagicLinkToken {
  public consumed: boolean;

  public constructor(
    public readonly token: string,
    public readonly subject: string,
    public readonly purpose: MagicLinkPurpose,
    public readonly expiresAt: number,
    consumed: boolean = false,
  ) {
    this.consumed = consumed;
  }

  public isExpired(now: number = Date.now()): boolean {
    return now > this.expiresAt;
  }
}
