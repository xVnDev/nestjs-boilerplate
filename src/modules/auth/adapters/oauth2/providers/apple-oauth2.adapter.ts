/**
 * @file Thin Apple OAuth2 provider adapter.
 */

import { OAuth2ProviderAdapterBase } from './oauth2-provider-adapter.base.js';
import type { RawOAuth2Profile } from '../profile-normalizer.js';

export class AppleOAuth2Adapter extends OAuth2ProviderAdapterBase {
  public readonly providerName = 'apple';

  protected get defaultAuthorizationURL(): string {
    return 'https://appleid.apple.com/auth/authorize';
  }

  protected get defaultTokenURL(): string {
    return 'https://appleid.apple.com/auth/token';
  }

  protected get defaultUserInfoURL(): string {
    return '';
  }

  protected get defaultScope(): string | string[] {
    return ['name', 'email'];
  }

  protected extract(raw: unknown): RawOAuth2Profile {
    const r = (raw ?? {}) as Record<string, unknown>;
    // Apple may wrap the profile under id_token payload already decoded.
    const payload =
      r.id_token && typeof r.id_token === 'string'
        ? (this.decodeIdToken(r.id_token as string) as Record<string, unknown>)
        : r;
    const src = payload && typeof payload === 'object' ? payload : r;
    return {
      sub: (src.sub ?? src.id ?? r.sub) as unknown,
      email: (src.email ?? r.email) as unknown,
      emailVerified: (src.email_verified ??
        src.verified_email ??
        src.emailVerified ??
        r.email_verified) as unknown,
      displayName: (src.name ?? r.name ?? r.displayName) as unknown,
      provider: 'apple',
    };
  }
}

export default AppleOAuth2Adapter;
