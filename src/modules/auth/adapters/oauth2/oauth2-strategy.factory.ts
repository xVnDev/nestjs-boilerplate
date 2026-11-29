/**
 * @file Generic OAuth2 strategy factory.
 *
 * Wires a Passport OAuth2 strategy from configuration only. No provider-specific
 * branching lives here; profile fetching is delegated to the injected
 * {@link OAuth2ProviderPort}.
 */

import OAuth2Strategy from 'passport-oauth2';
import type { OAuth2ProviderPort } from '../../domain/oauth2/oauth2-provider.port.js';

export interface OAuth2StrategyConfig {
  authorizationURL: string;
  tokenURL: string;
  clientID: string;
  clientSecret: string;
  callbackURL?: string;
  scope?: string | string[];
  provider?: OAuth2ProviderPort;
}

export function createOAuth2Strategy(
  config: OAuth2StrategyConfig,
  provider?: OAuth2ProviderPort,
): OAuth2Strategy {
  const port = provider ?? config.provider;
  if (!config.callbackURL || config.callbackURL.trim().length === 0) {
    throw new Error('callbackURL is required');
  }
  if (!port) {
    throw new Error('OAuth2ProviderPort is required');
  }

  const options = {
    authorizationURL: config.authorizationURL,
    tokenURL: config.tokenURL,
    clientID: config.clientID,
    clientSecret: config.clientSecret,
    callbackURL: config.callbackURL,
    scope: config.scope,
  };

  const strategy = new OAuth2Strategy(
    options,
    (accessToken: any, refreshToken: any, _profile: any, done: any) => {
      port
        .getProfile({ accessToken, refreshToken })
        .then((profile) => done(null, profile as any))
        .catch((err) => done(err));
    },
  );

  (strategy as any).__provider = port;
  return strategy;
}
