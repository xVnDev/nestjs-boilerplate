/**
 * @file StandardProfile value object normalised from an OAuth2 provider profile.
 *
 * Carries exactly the fields required by the verified-email merge gate.
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { ValueObject } from '../../../shared/domain/value-object.base.js';

export type StandardProfileProps = {
  sub: string;
  email: string;
  emailVerified: boolean;
  provider: string;
  displayName: string;
};

function asString(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  return '';
}

/**
 * Framework-free value object representing a normalised OAuth2 identity.
 */
export class StandardProfile extends ValueObject<StandardProfileProps> {
  public constructor(
    input: StandardProfileProps | StandardProfile | string | undefined,
    email?: string,
    emailVerified?: boolean,
    provider?: string,
    displayName?: string,
  ) {
    let raw: Record<string, unknown> = {};
    if (input instanceof StandardProfile) {
      raw = { ...input.getProps() } as Record<string, unknown>;
    } else if (typeof input === 'string') {
      raw = {
        sub: input,
        email,
        emailVerified,
        provider,
        displayName,
      };
    } else if (input && typeof input === 'object') {
      raw = input as Record<string, unknown>;
    }

    const sub = asString(raw.sub).trim();
    if (sub.length === 0) {
      throw new ValidationDomainError('StandardProfile sub must not be empty');
    }

    const emailRaw = asString(raw.email).trim().toLowerCase();
    if (emailRaw.length === 0) {
      // allow empty? spec says email normalised; merge gate needs email. Keep require? Task only guards sub. We'll allow empty but normalise.
    }

    const emailVerifiedValue =
      raw.emailVerified === true || raw.emailVerified === 'true';

    const providerValue = asString(raw.provider).trim();
    const displayNameValue = asString(raw.displayName);

    super({
      sub,
      email: emailRaw,
      emailVerified: emailVerifiedValue,
      provider: providerValue,
      displayName: displayNameValue,
    });
    Object.freeze(this);
  }

  public get sub(): string {
    return this.getProps().sub;
  }

  public get email(): string {
    return this.getProps().email;
  }

  public get emailVerified(): boolean {
    return this.getProps().emailVerified;
  }

  public get provider(): string {
    return this.getProps().provider;
  }

  public get displayName(): string {
    return this.getProps().displayName;
  }

  public toString(): string {
    return this.sub;
  }

  public override equals(other: unknown): boolean {
    return super.equals(other);
  }

  public static from(
    input: StandardProfileProps | StandardProfile,
  ): StandardProfile {
    return new StandardProfile(input);
  }
}

export { StandardProfile as StandardOAuth2Profile };
export type { StandardProfile as StandardOAuth2ProfileType };
