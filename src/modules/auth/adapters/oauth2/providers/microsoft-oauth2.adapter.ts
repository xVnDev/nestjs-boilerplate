/**
 * @file Thin Microsoft OAuth2 provider adapter.
 */

import { OAuth2ProviderAdapterBase } from './oauth2-provider-adapter.base.js';
import type { RawOAuth2Profile } from '../profile-normalizer.js';

export class MicrosoftOAuth2Adapter extends OAuth2ProviderAdapterBase {
  public readonly providerName = 'microsoft';

  public get defaultAuthorizationURL(): string {
    const tenant = this.tenant || 'common';
    return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`;
  }

  public get defaultTokenURL(): string {
    const tenant = this.tenant || 'common';
    return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;
  }

  public get defaultUserInfoURL(): string {
    return 'https://graph.microsoft.com/v1.0/me';
  }

  public get defaultScope(): string | string[] {
    return ['openid', 'email', 'profile', 'User.Read'];
  }

  protected extract(raw: unknown): RawOAuth2Profile {
    const r = (raw ?? {}) as Record<string, unknown>;
    return {
      sub: (r.sub ?? r.oid ?? r.id) as unknown,
      email: (r.mail ??
        r.userPrincipalName ??
        r.email ??
        r.preferred_username) as unknown,
      emailVerified: (r.email_verified ??
        r.verified_email ??
        r.emailVerified ??
        r.verified) as unknown,
      displayName: (r.displayName ?? r.name ?? r.givenName) as unknown,
      provider: 'microsoft',
    };
  }
}

export default MicrosoftOAuth2Adapter;
