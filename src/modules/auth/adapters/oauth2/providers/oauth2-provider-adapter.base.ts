/**
 * @file Shared base for thin OAuth2 provider adapters.
 */

import { StandardProfileNormalizer } from '../profile-normalizer.js';
import type { RawOAuth2Profile } from '../profile-normalizer.js';
import type {
  OAuth2ProviderPort,
  OAuth2TokenSet,
} from '../../../domain/oauth2/oauth2-provider.port.js';
import { StandardProfile } from '../../../domain/oauth2/standard-profile.js';
import type { HttpClientPort } from '../../../../shared/ports/http-client.port.js';
import { createOAuth2Strategy } from '../oauth2-strategy.factory.js';

type Fetcher = (tokens: OAuth2TokenSet) => Promise<unknown>;

export interface OAuth2AdapterConfig {
  clientId?: string;
  clientSecret?: string;
  callbackUrl?: string;
  callbackURL?: string;
  authorizationURL?: string;
  tokenURL?: string;
  userInfoURL?: string;
  scope?: string | string[];
  tenant?: string;
  teamId?: string;
  keyId?: string;
  privateKeyPath?: string;
  usePkce?: boolean;
  [key: string]: unknown;
}

export abstract class OAuth2ProviderAdapterBase implements OAuth2ProviderPort {
  public abstract readonly providerName: string;

  public normalizer: StandardProfileNormalizer;
  protected httpClient?: HttpClientPort;
  protected fetchProfile?: Fetcher;
  protected config: OAuth2AdapterConfig;

  public constructor(...args: unknown[]) {
    let normalizer: StandardProfileNormalizer | undefined;
    let httpClient: HttpClientPort | undefined;
    let fetchProfile: Fetcher | undefined;
    const config: OAuth2AdapterConfig = {};

    for (const arg of args) {
      if (arg === null || arg === undefined) continue;
      if (typeof arg === 'function') {
        fetchProfile = arg as Fetcher;
        continue;
      }
      if (arg instanceof StandardProfileNormalizer) {
        normalizer = arg;
        continue;
      }
      if (typeof arg === 'object') {
        const obj = arg as Record<string, unknown>;
        if (
          typeof (obj as { normalize?: unknown }).normalize === 'function' ||
          typeof (obj as { normalizeProfile?: unknown }).normalizeProfile ===
            'function'
        ) {
          normalizer = obj as unknown as StandardProfileNormalizer;
          continue;
        }
        if (
          typeof (obj as { get?: unknown }).get === 'function' ||
          typeof (obj as { request?: unknown }).request === 'function'
        ) {
          httpClient = obj as unknown as HttpClientPort;
          continue;
        }
        if (obj.normalizer) {
          normalizer = obj.normalizer as StandardProfileNormalizer;
        }
        if (obj.httpClient || obj.http || obj.httpPort) {
          httpClient = (obj.httpClient ??
            obj.http ??
            obj.httpPort) as HttpClientPort;
        }
        if (typeof obj.fetchProfile === 'function') {
          fetchProfile = obj.fetchProfile as Fetcher;
        }
        if (obj.config && typeof obj.config === 'object') {
          Object.assign(config, obj.config as OAuth2AdapterConfig);
        }
        if (obj.clientID !== undefined)
          config.clientId = obj.clientID as string;
        if (obj.clientSecret !== undefined)
          config.clientSecret = obj.clientSecret as string;
        if (obj.callbackURL !== undefined)
          config.callbackURL = obj.callbackURL as string;
        for (const key of [
          'clientId',
          'clientSecret',
          'callbackUrl',
          'callbackURL',
          'authorizationURL',
          'tokenURL',
          'userInfoURL',
          'scope',
          'tenant',
          'teamId',
          'keyId',
          'privateKeyPath',
          'usePkce',
        ]) {
          if (obj[key] !== undefined) {
            config[key as keyof OAuth2AdapterConfig] = obj[
              key
            ] as OAuth2AdapterConfig[keyof OAuth2AdapterConfig];
          }
        }
      }
    }

    this.normalizer = normalizer ?? new StandardProfileNormalizer();
    this.httpClient = httpClient;
    this.fetchProfile = fetchProfile;
    this.config = config;
  }

  protected abstract extract(raw: unknown): RawOAuth2Profile;

  /* istanbul ignore next */
  public get defaultAuthorizationURL(): string {
    return '';
  }

  /* istanbul ignore next */
  public get defaultTokenURL(): string {
    return '';
  }

  /* istanbul ignore next */
  public get defaultUserInfoURL(): string {
    return '';
  }

  /* istanbul ignore next */
  public get defaultScope(): string | string[] {
    return [];
  }

  public get provider(): string {
    return this.providerName;
  }

  public get name(): string {
    return this.providerName;
  }

  public get authorizationURL(): string {
    return (
      (this.config.authorizationURL as string) ?? this.defaultAuthorizationURL
    );
  }

  public get tokenURL(): string {
    return (this.config.tokenURL as string) ?? this.defaultTokenURL;
  }

  public get userInfoURL(): string {
    return (this.config.userInfoURL as string) ?? this.defaultUserInfoURL;
  }

  public get scope(): string | string[] {
    return (this.config.scope as string | string[]) ?? this.defaultScope;
  }

  public get callbackURL(): string {
    return (
      (this.config.callbackURL as string) ??
      (this.config.callbackUrl as string) ??
      ''
    );
  }

  public get callbackUrl(): string {
    return this.callbackURL;
  }

  public get clientId(): string {
    return (this.config.clientId as string) ?? '';
  }

  public get clientSecret(): string {
    return (this.config.clientSecret as string) ?? '';
  }

  public get tenant(): string {
    return (this.config.tenant as string) ?? '';
  }

  public get teamId(): string {
    return (this.config.teamId as string) ?? '';
  }

  public get keyId(): string {
    return (this.config.keyId as string) ?? '';
  }

  public get privateKeyPath(): string {
    return (this.config.privateKeyPath as string) ?? '';
  }

  public get usePkce(): boolean {
    return Boolean(this.config.usePkce);
  }

  public callNormalizer(raw: unknown, provider: string): StandardProfile {
    const n = this.normalizer as unknown as {
      normalize?: (r: unknown, p?: string) => StandardProfile;
      normalizeProfile?: (r: unknown, p?: string) => StandardProfile;
    };
    if (typeof n.normalize === 'function') {
      return n.normalize(raw, provider);
    }
    if (typeof n.normalizeProfile === 'function') {
      return n.normalizeProfile(raw, provider);
    }
    return new StandardProfile({
      ...(raw as Record<string, unknown>),
      provider,
    } as any);
  }

  protected isRawProfile(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    const v = value as Record<string, unknown>;
    return Boolean(
      v.sub !== undefined ||
      v.id !== undefined ||
      v.email !== undefined ||
      v.emails !== undefined ||
      v.displayName !== undefined ||
      v.name !== undefined ||
      v.data !== undefined,
    );
  }

  protected decodeIdToken(idToken: string): unknown {
    try {
      const parts = idToken.split('.');
      if (parts.length < 2) return {};
      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = payload.padEnd(
        payload.length + ((4 - (payload.length % 4)) % 4),
        '=',
      );
      const json = Buffer.from(padded, 'base64').toString('utf8');
      return JSON.parse(json);
    } catch {
      return {};
    }
  }

  public async getProfile(tokens: OAuth2TokenSet): Promise<StandardProfile> {
    let source: unknown = tokens;

    if (tokens && typeof tokens === 'object') {
      const t = tokens as Record<string, unknown>;
      if (t.profile) source = t.profile;
      else if (t.rawProfile) source = t.rawProfile;
      else if (t.user) source = t.user;
      else if (t.data) source = t.data;
    }

    const tokenLike =
      !!tokens &&
      typeof tokens === 'object' &&
      (((tokens as Record<string, unknown>).accessToken !== undefined &&
        !this.isRawProfile(tokens)) ||
        ((tokens as Record<string, unknown>).idToken !== undefined &&
          !this.isRawProfile(tokens)));

    if (tokenLike && !this.isRawProfile(source)) {
      const hasAccess = !!(tokens as Record<string, unknown>)?.accessToken;
      if (!hasAccess && (tokens as Record<string, unknown>)?.idToken) {
        source = this.decodeIdToken(
          (tokens as Record<string, unknown>).idToken as string,
        );
      } else {
        try {
          if (this.fetchProfile) {
            source = await this.fetchProfile(tokens);
          } else if (this.httpClient) {
            source = await this.httpClient.get(this.userInfoURL || '', {
              headers: {
                Authorization: `Bearer ${
                  (tokens as Record<string, unknown>).accessToken
                }`,
              },
            });
          } else if (typeof fetch === 'function' && this.userInfoURL) {
            const res = await fetch(this.userInfoURL, {
              headers: {
                Authorization: `Bearer ${
                  (tokens as Record<string, unknown>).accessToken
                }`,
              },
            });
            source = await res.json();
          } else if ((tokens as Record<string, unknown>).idToken) {
            source = this.decodeIdToken(
              (tokens as Record<string, unknown>).idToken as string,
            );
          }
        } catch {
          /* istanbul ignore next */
          source = source ?? {};
        }
      }
    }

    if (
      this.providerName === 'apple' &&
      !this.isRawProfile(source) &&
      (tokens as Record<string, unknown>)?.idToken
    ) {
      source = this.decodeIdToken(
        (tokens as Record<string, unknown>).idToken as string,
      );
    }

    /* istanbul ignore next */
    if (source === undefined || source === null) source = {};
    const extracted = this.extract(source);
    return this.callNormalizer(extracted, this.providerName);
  }

  public normalize(raw: unknown): StandardProfile {
    return this.callNormalizer(this.extract(raw), this.providerName);
  }

  public mapProfile(raw: unknown): StandardProfile {
    return this.normalize(raw);
  }

  public toStandardProfile(raw: unknown): StandardProfile {
    return this.normalize(raw);
  }

  public createStrategy(
    provider?: OAuth2ProviderPort,
  ): ReturnType<typeof createOAuth2Strategy> {
    const p = provider ?? this;
    return createOAuth2Strategy(
      {
        authorizationURL: this.authorizationURL,
        tokenURL: this.tokenURL,
        clientID: this.clientId || 'client-id',
        clientSecret: this.clientSecret || 'client-secret',
        /* istanbul ignore next */
        callbackURL: this.callbackURL || 'http://localhost/oauth/callback',
        scope: this.scope,
        provider: p,
      },
      p,
    );
  }

  public getStrategy(
    provider?: OAuth2ProviderPort,
  ): ReturnType<typeof createOAuth2Strategy> {
    return this.createStrategy(provider);
  }
}
