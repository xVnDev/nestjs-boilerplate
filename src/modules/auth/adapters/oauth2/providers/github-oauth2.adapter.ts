/**
 * @file Thin GitHub OAuth2 provider adapter.
 */

import { OAuth2ProviderAdapterBase } from './oauth2-provider-adapter.base.js';
import type { RawOAuth2Profile } from '../profile-normalizer.js';

export class GitHubOAuth2Adapter extends OAuth2ProviderAdapterBase {
  public readonly providerName = 'github';

  protected get defaultAuthorizationURL(): string {
    return 'https://github.com/login/oauth/authorize';
  }

  protected get defaultTokenURL(): string {
    return 'https://github.com/login/oauth/access_token';
  }

  protected get defaultUserInfoURL(): string {
    return 'https://api.github.com/user';
  }

  protected get defaultScope(): string | string[] {
    return ['read:user', 'user:email'];
  }

  protected extract(raw: unknown): RawOAuth2Profile {
    const r = (raw ?? {}) as Record<string, unknown>;
    const emails = Array.isArray(r.emails) ? (r.emails as unknown[]) : null;
    let email: unknown = r.email;
    let verified: unknown = r.email_verified ?? r.verified ?? r.verified_email;
    if (!email && emails) {
      const primary =
        (emails.find((e) => (e as Record<string, unknown>).primary) as
          | Record<string, unknown>
          | undefined) ?? (emails[0] as Record<string, unknown> | undefined);
      email = primary?.email;
      verified = primary?.verified ?? verified;
    }
    return {
      sub: r.id !== undefined ? String(r.id) : (r.sub as unknown),
      email,
      emailVerified: verified,
      displayName: (r.displayName ?? r.name ?? r.login) as unknown,
      provider: 'github',
    };
  }
}

export default GitHubOAuth2Adapter;
