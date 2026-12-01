/**
 * @file OTP challenge value object.
 */

export enum OtpPurpose {
  Login = 'login',
  Registration = 'registration',
  PasswordReset = 'password-reset',
  Mfa = 'mfa',
}

export class OtpChallenge {
  public attempts: number;

  public constructor(
    public readonly subjectHash: string,
    public readonly purpose: OtpPurpose,
    public readonly codeHash: string,
    public expiresAt: number,
    public readonly maxAttempts: number = 5,
  ) {
    this.attempts = 0;
  }

  public isExpired(now: number = Date.now()): boolean {
    return now > this.expiresAt;
  }

  public canAttempt(): boolean {
    return this.attempts < this.maxAttempts;
  }

  public recordAttempt(): void {
    this.attempts += 1;
  }
}
