/**
 * @file Thin Google OAuth2 provider adapter.
 */

import { OAuth2ProviderAdapterBase } from './oauth2-provider-adapter.base.js';
import type { RawOAuth2Profile } from '../profile-normalizer.js';

export class GoogleOAuth2Adapter extends OAuth2ProviderAdapterBase {
  public readonly providerName = 'google';

  protected get defaultAuthorizationURL(): string {
    return 'https://accounts.google.com/o/oauth2/v2/auth';
  }

  protected get defaultTokenURL(): string {
    return 'https://oauth2.googleapis.com/token';
  }

  protected get defaultUserInfoURL(): string {
    return 'https://openidconnect.googleapis.com/v1/userinfo';
  }

  protected get defaultScope(): string | string[] {
    return ['openid', 'email', 'profile'];
  }

  protected extract(raw: unknown): RawOAuth2Profile {
    const r = (raw ?? {}) as Record<string, unknown>;
    const emails = Array.isArray(r.emails) ? (r.emails as unknown[]) : [];
    const first = (emails[0] ?? {}) as Record<string, unknown>;
    return {
      sub: (r.sub ?? r.id) as unknown,
      email: (r.email ?? first.value ?? first.email) as unknown,
      emailVerified: (r.email_verified ??
        r.verified_email ??
        r.emailVerified ??
        first.verified) as unknown,
      displayName: (r.displayName ?? r.name ?? r.display_name) as unknown,
      provider: 'google',
    };
  }
}

export default GoogleOAuth2Adapter;
