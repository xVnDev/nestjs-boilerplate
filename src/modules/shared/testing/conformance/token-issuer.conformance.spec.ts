import { expect } from 'vitest';
import { definePortConformance } from '../conformance.js';
import { tokenIssuerMemoryAdapter } from '../fixtures/memory-adapters.js';

definePortConformance(
  'TokenIssuer',
  [tokenIssuerMemoryAdapter],
  (getAdapter) => {
    it('issues and verifies a token', async () => {
      const adapter = getAdapter();
      const token = await adapter.issueAccessToken({ sub: '1', userId: '1' });
      await adapter.issueRefreshToken({ sub: '1', userId: '1' });
      expect(typeof token).toBe('string');
      const claims = await adapter.verify(token);
      expect(claims.sub).toBe('1');
    });

    it('issues a refresh token', async () => {
      const adapter = getAdapter();
      const token = await adapter.issueRefreshToken({ sub: '1', userId: '1' });
      expect(typeof token).toBe('string');
    });
  },
);

it('adapter is named in-memory', () => {
  expect(tokenIssuerMemoryAdapter.name).toBe('in-memory');
});
