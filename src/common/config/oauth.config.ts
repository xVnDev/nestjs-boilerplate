/**
 * @file Typed OAuth2 configuration slice registered via registerAs.
 */

import { registerAs } from '@nestjs/config';
import type { Env } from './env.interface.js';

export interface OAuth2ProviderConfig {
  clientId: string;
  clientSecret: string;
}

export interface OAuth2Config {
  google: OAuth2ProviderConfig;
  microsoft: OAuth2ProviderConfig;
  github: OAuth2ProviderConfig;
  apple: OAuth2ProviderConfig;
  x: OAuth2ProviderConfig;
}

export const oauthConfig = registerAs<OAuth2Config>('oauth2', () => {
  const env = process.env as unknown as Env;
  const pick = (idKey: keyof Env, secretKey: keyof Env) => ({
    clientId: (env[idKey] as string) || '',
    clientSecret: (env[secretKey] as string) || '',
  });
  return {
    google: pick('GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'),
    microsoft: pick('MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'),
    github: pick('GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'),
    apple: pick('APPLE_CLIENT_ID', 'APPLE_CLIENT_SECRET'),
    x: pick('X_CLIENT_ID', 'X_CLIENT_SECRET'),
  };
});

export const OAUTH2_CONFIG = oauthConfig.KEY;
export const OAUTH_CONFIG = OAUTH2_CONFIG;

export type OAuth2ConfigType = ReturnType<typeof oauthConfig>;
