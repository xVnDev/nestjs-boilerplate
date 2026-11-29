/**
 * @file Typed OAuth2 configuration slice registered via registerAs.
 */

import { registerAs } from '@nestjs/config';
import type { Env } from './env.interface.js';

export interface OAuth2ProviderConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  callbackURL: string;
  authorizationURL?: string;
  tokenURL?: string;
  userInfoURL?: string;
  scope?: string[];
  // Microsoft
  tenant?: string;
  // Apple
  teamId?: string;
  keyId?: string;
  privateKeyPath?: string;
  // X
  usePkce?: boolean;
}

export interface OAuth2Config {
  google: OAuth2ProviderConfig;
  microsoft: OAuth2ProviderConfig;
  github: OAuth2ProviderConfig;
  apple: OAuth2ProviderConfig;
  x: OAuth2ProviderConfig;
}

const pick = (
  env: Env,
  idKey: keyof Env,
  secretKey: keyof Env,
  callbackKey: keyof Env,
): OAuth2ProviderConfig => ({
  clientId: (env[idKey] as string) || '',
  clientSecret: (env[secretKey] as string) || '',
  callbackUrl: (env[callbackKey] as string) || '',
  callbackURL: (env[callbackKey] as string) || '',
});

export const oauthConfig = registerAs<OAuth2Config>('oauth2', () => {
  const env = process.env as unknown as Env;
  const google = pick(
    env,
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'GOOGLE_CALLBACK_URL',
  );
  const microsoft = {
    ...pick(
      env,
      'MICROSOFT_CLIENT_ID',
      'MICROSOFT_CLIENT_SECRET',
      'MICROSOFT_CALLBACK_URL',
    ),
    tenant: env.MICROSOFT_TENANT || 'common',
  };
  const github = pick(
    env,
    'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET',
    'GITHUB_CALLBACK_URL',
  );
  const apple = {
    ...pick(
      env,
      'APPLE_CLIENT_ID',
      'APPLE_CLIENT_SECRET',
      'APPLE_CALLBACK_URL',
    ),
    teamId: env.APPLE_TEAM_ID || '',
    keyId: env.APPLE_KEY_ID || '',
    privateKeyPath: env.APPLE_PRIVATE_KEY_PATH || '',
  };
  const x = {
    ...pick(env, 'X_CLIENT_ID', 'X_CLIENT_SECRET', 'X_CALLBACK_URL'),
    usePkce: (env.X_USE_PKCE || '').toLowerCase() === 'true',
  };

  return { google, microsoft, github, apple, x };
});

export const OAUTH2_CONFIG = oauthConfig.KEY;
export const OAUTH_CONFIG = OAUTH2_CONFIG;

export type OAuth2ConfigType = ReturnType<typeof oauthConfig>;
