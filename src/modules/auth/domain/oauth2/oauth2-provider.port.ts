/**
 * @file OAuth2 provider port: token set -> normalised StandardProfile.
 */

import type { StandardProfile } from './standard-profile.js';

/**
 * Loose token set returned by an OAuth2 provider.
 */
export type OAuth2TokenSet = {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: Date | number;
  tokenType?: string;
  scope?: string;
  idToken?: string;
  [key: string]: unknown;
};

/**
 * Narrow port implemented by every OAuth2 provider adapter.
 */
export type OAuth2Provider = OAuth2ProviderPort;

export interface OAuth2ProviderPort {
  getProfile(tokens: OAuth2TokenSet): Promise<StandardProfile>;
}
