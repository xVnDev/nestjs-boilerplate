/**
 * @file TOTP enrollment entity.
 */

export class TotpEnrollment {
  public enabled: boolean;

  public constructor(
    public readonly userId: string,
    public secret: string,
    enabled: boolean = false,
  ) {
    this.enabled = enabled;
  }

  public static create(userId: string, secret: string): TotpEnrollment {
    return new TotpEnrollment(userId, secret, false);
  }

  public enable(): void {
    this.enabled = true;
  }

  public disable(): void {
    this.enabled = false;
  }
}
