/**
 * @file Standard OAuth2 profile normalizer.
 *
 * Single place where raw provider profiles are mapped to {@link StandardProfile}.
 */

import { StandardProfile } from '../../domain/oauth2/standard-profile.js';
import type { StandardProfileProps } from '../../domain/oauth2/standard-profile.js';

export interface RawOAuth2Profile {
  sub?: unknown;
  id?: unknown;
  email?: unknown;
  email_verified?: unknown;
  emailVerified?: unknown;
  verified_email?: unknown;
  name?: unknown;
  displayName?: unknown;
  provider?: unknown;
  [key: string]: unknown;
}

export class StandardProfileNormalizer {
  public normalize(raw: RawOAuth2Profile, provider?: string): StandardProfile {
    const sub = (raw.sub ?? raw.id ?? '').toString();
    const email = (raw.email ?? '').toString();
    const verifiedFlag =
      raw.emailVerified ?? raw.email_verified ?? raw.verified_email;
    const emailVerified = verifiedFlag === true || verifiedFlag === 'true';
    const displayName = (raw.displayName ?? raw.name ?? '').toString();
    const resolvedProvider = (raw.provider ?? provider ?? '')
      .toString()
      .trim()
      .toLowerCase();

    const props: StandardProfileProps = {
      sub,
      email,
      emailVerified,
      provider: resolvedProvider,
      displayName,
    };
    return new StandardProfile(props);
  }

  public normalizeProfile(
    raw: RawOAuth2Profile,
    provider?: string,
  ): StandardProfile {
    return this.normalize(raw, provider);
  }
}

export { StandardProfileNormalizer as OAuth2ProfileNormalizer };
export { StandardProfileNormalizer as ProfileNormalizer };
