import { describe, expect, it } from 'vitest';
import { oauthConfig } from './oauth.config.js';

describe('oauthConfig', () => {
  it('returns typed values', () => {
    const cfg = (oauthConfig as any)();
    expect(cfg.google).toBeTruthy();
    expect(cfg.microsoft).toBeTruthy();
    expect(cfg.github).toBeTruthy();
    expect(cfg.apple).toBeTruthy();
    expect(cfg.x).toBeTruthy();
  });
});
