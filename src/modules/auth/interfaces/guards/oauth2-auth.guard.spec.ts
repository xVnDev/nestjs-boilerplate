import { describe, expect, it } from 'vitest';
import { OAuth2AuthGuard } from './oauth2-auth.guard.js';

describe('OAuth2AuthGuard', () => {
  it('is defined', () => {
    expect(OAuth2AuthGuard).toBeTruthy();
  });
});
