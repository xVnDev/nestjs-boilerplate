/**
 * @file Thin X (Twitter) OAuth2 provider adapter.
 */

import { OAuth2ProviderAdapterBase } from './oauth2-provider-adapter.base.js';
import type { RawOAuth2Profile } from '../profile-normalizer.js';

export class XOAuth2Adapter extends OAuth2ProviderAdapterBase {
  public readonly providerName = 'x';

  public get defaultAuthorizationURL(): string {
    return 'https://twitter.com/i/oauth2/authorize';
  }

  public get defaultTokenURL(): string {
    return 'https://api.twitter.com/2/oauth2/token';
  }

  public get defaultUserInfoURL(): string {
    return 'https://api.twitter.com/2/users/me?user.fields=verified';
  }

  public get defaultScope(): string | string[] {
    return ['tweet.read', 'users.read', 'offline.access'];
  }

  protected extract(raw: unknown): RawOAuth2Profile {
    const r = (raw ?? {}) as Record<string, unknown>;
    const data = (r.data ?? r) as Record<string, unknown>;
    return {
      sub:
        data.id !== undefined
          ? String(data.id)
          : ((data.sub ?? r.id ?? r.sub) as unknown),
      id: data.id ?? r.id,
      email: (data.email ?? r.email) as unknown,
      emailVerified: (data.verified ??
        data.email_verified ??
        r.verified ??
        r.email_verified) as unknown,
      displayName: (data.name ??
        data.username ??
        r.name ??
        r.username) as unknown,
      provider: 'x',
    };
  }
}

export default XOAuth2Adapter;
