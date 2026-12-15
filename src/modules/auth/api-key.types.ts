/**
 * What an API key may do. `read` covers `GET` and `HEAD`; `write` covers
 * every request that changes something. A key created without scopes gets
 * both, which is what keys had before scopes existed.
 */
export const apiKeyScopes = ['read', 'write'] as const;

export type ApiKeyScope = (typeof apiKeyScopes)[number];

export const defaultApiKeyScopes: readonly ApiKeyScope[] = apiKeyScopes;

/** Longest name a key may carry, matching the column. */
export const apiKeyNameMaxLength = 64;
