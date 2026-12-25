import type { AuthenticationStorage } from '@nestjs/authentication';
import type { DataSource } from 'typeorm';
import { TypeOrmAuthenticationStore } from './typeorm-authentication.store.js';

const createStore = (maxPendingEmailTokens?: number) => {
  // A SELECT answers its rows; a DELETE or UPDATE with RETURNING answers
  // `[rows, rowCount]`, so the tests of those say so.
  const query = vi.fn().mockResolvedValue([]);
  const transaction = vi.fn(
    async (run: (manager: { query: typeof query }) => unknown) =>
      run({ query }),
  );
  const registerSource = vi.fn();
  const dataSource = { query, transaction } as unknown as DataSource;
  const storage = { registerSource } as unknown as AuthenticationStorage;
  const store = new TypeOrmAuthenticationStore(
    dataSource,
    storage,
    maxPendingEmailTokens,
  );

  return { store, query, registerSource };
};

const createdAt = new Date('2026-01-01T00:00:00.000Z');
const expiresAt = new Date('2026-01-08T00:00:00.000Z');
const lastActiveAt = new Date('2026-01-02T00:00:00.000Z');
const usedAt = new Date('2026-01-03T00:00:00.000Z');

describe('TypeOrmAuthenticationStore', () => {
  it('registers every contract it implements', () => {
    const { store, registerSource } = createStore();

    expect(registerSource).toHaveBeenCalledWith({
      sessions: store,
      refreshTokens: store,
      emailTokens: store,
      mfa: store,
      magicLinks: store,
      magicLinkCodes: store,
      handoffs: store,
      oidcStates: store,
      passkeys: store,
    });
  });

  describe('sessions', () => {
    const row = {
      id: 'session',
      user_id: 'user',
      created_at: createdAt,
      expires_at: expiresAt,
      last_active_at: lastActiveAt,
      mfa: 'verified' as const,
      metadata: { userAgent: 'vitest' },
    };

    it('reads a session with its optional columns', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([row]);

      await expect(store.getSession('session')).resolves.toEqual({
        id: 'session',
        userId: 'user',
        createdAt,
        expiresAt,
        lastActiveAt,
        mfa: 'verified',
        metadata: { userAgent: 'vitest' },
      });
    });

    it('leaves absent optional columns out', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([{ ...row, mfa: null, metadata: null }]);

      await expect(store.getSession('session')).resolves.toEqual({
        id: 'session',
        userId: 'user',
        createdAt,
        expiresAt,
        lastActiveAt,
      });
    });

    it('reports an unknown session', async () => {
      const { store } = createStore();

      await expect(store.getSession('session')).resolves.toBeUndefined();
    });

    it('stores a new session, then drops the expired ones', async () => {
      const { store, query } = createStore();

      await store.createSession({
        id: 'session',
        userId: 'user',
        createdAt,
        expiresAt,
        lastActiveAt,
      });

      expect(query).toHaveBeenCalledTimes(2);
      expect(query.mock.calls[0][1]).toEqual([
        'session',
        'user',
        createdAt,
        expiresAt,
        lastActiveAt,
        null,
        null,
      ]);
      expect(query.mock.calls[1][1]).toEqual([createdAt]);
    });

    it('stores the second factor and the metadata of a session', async () => {
      const { store, query } = createStore();

      await store.createSession({
        id: 'session',
        userId: 'user',
        createdAt,
        expiresAt,
        lastActiveAt,
        mfa: 'pending',
        metadata: { ip: '127.0.0.1' },
      });

      expect(query.mock.calls[0][1]).toEqual([
        'session',
        'user',
        createdAt,
        expiresAt,
        lastActiveAt,
        'pending',
        { ip: '127.0.0.1' },
      ]);
    });

    it('moves the last activity forward only', async () => {
      const { store, query } = createStore();

      await store.touchSession('session', lastActiveAt);

      expect(query).toHaveBeenCalledTimes(1);
      expect(query.mock.calls[0][0]).toContain(
        'WHERE id = $1 AND last_active_at < $2',
      );
      expect(query.mock.calls[0][1]).toEqual(['session', lastActiveAt]);
    });

    it('reports whether the delete removed the session', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ id: 'session' }], 1]);
      await expect(store.deleteSession('session')).resolves.toBe(true);

      query.mockResolvedValueOnce([[], 0]);
      await expect(store.deleteSession('session')).resolves.toBe(false);
    });

    it('lists the sessions of a user', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([row]);

      await expect(store.listUserSessions('user')).resolves.toEqual([
        {
          id: 'session',
          userId: 'user',
          createdAt,
          expiresAt,
          lastActiveAt,
          mfa: 'verified',
          metadata: { userAgent: 'vitest' },
        },
      ]);
    });

    it('deletes every session of a user', async () => {
      const { store, query } = createStore();

      await store.deleteUserSessions('user');

      expect(query).toHaveBeenCalledWith(expect.any(String), ['user']);
    });
  });

  describe('refresh tokens', () => {
    const row = {
      id: 'token',
      family_id: 'family',
      user_id: 'user',
      created_at: createdAt,
      expires_at: expiresAt,
      family_expires_at: expiresAt,
      used_at: usedAt,
      claims: { amr: ['pwd'] },
    };

    it('reads a token with its optional columns', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([row]);

      await expect(store.getRefreshToken('token')).resolves.toEqual({
        id: 'token',
        familyId: 'family',
        userId: 'user',
        createdAt,
        expiresAt,
        familyExpiresAt: expiresAt,
        usedAt,
        claims: { amr: ['pwd'] },
      });
    });

    it('leaves an unused token without claims bare', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([{ ...row, used_at: null, claims: null }]);

      await expect(store.getRefreshToken('token')).resolves.toEqual({
        id: 'token',
        familyId: 'family',
        userId: 'user',
        createdAt,
        expiresAt,
        familyExpiresAt: expiresAt,
      });
    });

    it('reports an unknown token', async () => {
      const { store } = createStore();

      await expect(store.getRefreshToken('token')).resolves.toBeUndefined();
    });

    it('starts the family and stores the token, then trims', async () => {
      const { store, query } = createStore();

      await store.saveRefreshToken({
        id: 'token',
        familyId: 'family',
        userId: 'user',
        createdAt,
        expiresAt,
        familyExpiresAt: expiresAt,
      });

      expect(query).toHaveBeenCalledTimes(4);
      expect(query.mock.calls[0][1]).toEqual(['family', 'user', createdAt]);
      expect(query.mock.calls[1][1]).toEqual([
        'token',
        'family',
        'user',
        createdAt,
        expiresAt,
        expiresAt,
        null,
        null,
      ]);
      expect(query.mock.calls[2][1]).toEqual([createdAt]);
    });

    it('stores the claims of a family', async () => {
      const { store, query } = createStore();

      await store.saveRefreshToken({
        id: 'token',
        familyId: 'family',
        userId: 'user',
        createdAt,
        expiresAt,
        familyExpiresAt: expiresAt,
        usedAt,
        claims: { amr: ['pwd'] },
      });

      expect(query.mock.calls[1][1]).toEqual([
        'token',
        'family',
        'user',
        createdAt,
        expiresAt,
        expiresAt,
        usedAt,
        { amr: ['pwd'] },
      ]);
    });

    it('marks a token used only once', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ id: 'token' }], 1]);
      await expect(store.markRefreshTokenUsed('token', usedAt)).resolves.toBe(
        true,
      );

      query.mockResolvedValueOnce([[], 0]);
      await expect(store.markRefreshTokenUsed('token', usedAt)).resolves.toBe(
        false,
      );
    });

    it('revokes the family of a known token', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([{ user_id: 'user' }]);

      await store.revokeRefreshTokenFamily('family');

      expect(query).toHaveBeenCalledTimes(2);
      expect(query.mock.calls[1][1]).toEqual(['family', 'user']);
    });

    it('does nothing for a family without tokens', async () => {
      const { store, query } = createStore();

      await store.revokeRefreshTokenFamily('family');

      expect(query).toHaveBeenCalledTimes(1);
    });

    it('reads whether the family is revoked', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([{ revoked: true }]);
      await expect(store.isRefreshTokenFamilyRevoked('family')).resolves.toBe(
        true,
      );

      query.mockResolvedValueOnce([{ revoked: false }]);
      await expect(store.isRefreshTokenFamilyRevoked('family')).resolves.toBe(
        false,
      );

      query.mockResolvedValueOnce([]);
      await expect(store.isRefreshTokenFamilyRevoked('family')).resolves.toBe(
        false,
      );
    });

    it('revokes every family of a user', async () => {
      const { store, query } = createStore();

      await store.revokeUserRefreshTokens('user');

      expect(query.mock.calls[0][1]).toEqual(['user']);
    });
  });

  describe('mfa', () => {
    it('reads and stores a totp record', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([
        {
          user_id: 'user',
          secret: 'enc-secret',
          confirmed: true,
          pending_secret: null,
          last_used_step: 7,
        },
      ]);

      await expect(store.getTotp('user')).resolves.toEqual({
        secret: 'enc-secret',
        confirmed: true,
        lastUsedStep: 7,
      });

      query.mockClear();
      await store.saveTotp('user', {
        secret: 'enc-secret',
        confirmed: false,
        pendingSecret: 'pending',
        lastUsedStep: 1,
      });
      expect(query.mock.calls[0][0]).toContain('GREATEST');
      expect(query.mock.calls[0][1]).toEqual([
        'user',
        'enc-secret',
        false,
        'pending',
        1,
      ]);
    });

    it('returns undefined for a missing totp record and deletes on null save', async () => {
      const { store, query } = createStore();

      await expect(store.getTotp('missing')).resolves.toBeUndefined();

      query.mockClear();
      await store.saveTotp('user', null);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM mfa_authenticators'),
        ['user'],
      );
    });

    it('replaces recovery codes and counts them', async () => {
      const query = vi.fn().mockResolvedValue([]);
      const registerSource = vi.fn();
      const manager = { query: vi.fn().mockResolvedValue([]) };
      const dataSource = {
        query,
        transaction: vi.fn(async (cb: (m: typeof manager) => Promise<void>) =>
          cb(manager),
        ),
      } as unknown as DataSource;
      const storage = { registerSource } as unknown as AuthenticationStorage;
      const store = new TypeOrmAuthenticationStore(dataSource, storage);

      await store.saveRecoveryCodes('user', ['h1', 'h2']);
      expect(manager.query).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('DELETE FROM mfa_recovery_codes'),
        ['user'],
      );
      expect(manager.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO mfa_recovery_codes'),
        ['user', 'h1'],
      );

      query.mockResolvedValueOnce([{ count: '3' }]);
      await expect(store.countRecoveryCodes('user')).resolves.toBe(3);
      query.mockResolvedValueOnce([]);
      await expect(store.countRecoveryCodes('user')).resolves.toBe(0);
    });

    it('claims a totp step only once', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ id: 'user' }], 1]);
      await expect(store.claimTotpStep('user', 42)).resolves.toBe(true);
      query.mockResolvedValueOnce([[], 0]);
      await expect(store.claimTotpStep('user', 42)).resolves.toBe(false);
    });

    it('consumes a recovery code only once', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ id: 'user' }], 1]);
      await expect(
        store.consumeRecoveryCode('user', 'code_hash'),
      ).resolves.toBe(true);
      query.mockResolvedValueOnce([[], 0]);
      await expect(
        store.consumeRecoveryCode('user', 'code_hash'),
      ).resolves.toBe(false);
    });

    it('records and counts MFA failures in the lockout window', async () => {
      const { store, query } = createStore();
      query
        .mockResolvedValueOnce([]) // insert
        .mockResolvedValueOnce([{ count: '5' }]) // count
        .mockResolvedValueOnce([]); // cleanup

      await expect(store.recordMfaFailure('user', 900000, 1000)).resolves.toBe(
        5,
      );
      expect(query.mock.calls[0][0]).toContain('INSERT INTO mfa_failures');
      expect(query.mock.calls[1][1]).toEqual(['user', String(1000 - 900000)]);

      query.mockReset();
      query.mockResolvedValueOnce([{ count: '2' }]);
      await expect(store.countMfaFailures('user', 900000, 1000)).resolves.toBe(
        2,
      );
      query.mockResolvedValueOnce([]);
      await expect(store.countMfaFailures('user', 900000, 1000)).resolves.toBe(
        0,
      );
    });

    it('clears failures', async () => {
      const { store, query } = createStore();
      await store.clearMfaFailures('user');
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM mfa_failures'),
        ['user'],
      );
    });
  });

  describe('emailed tokens', () => {
    const row = {
      id: 'token',
      purpose: 'password-reset' as const,
      user_id: 'user',
      email: 'ada@example.com',
      fingerprint: 'digest',
      created_at: createdAt,
      expires_at: expiresAt,
    };

    it('stores a token, then drops the expired and the over-cap ones', async () => {
      const { store, query } = createStore();

      await store.saveEmailToken({
        id: 'token',
        purpose: 'password-reset',
        userId: 'user',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
      });

      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0][1]).toEqual([
        'token',
        'password-reset',
        'user',
        'ada@example.com',
        null,
        createdAt,
        expiresAt,
      ]);
      expect(query.mock.calls[1][1]).toEqual([createdAt]);
      expect(query.mock.calls[2][1]).toEqual([10_000]);
    });

    it('keeps the pending tokens under a configured cap', async () => {
      const { store, query } = createStore(3);

      await store.saveEmailToken({
        id: 'token',
        purpose: 'password-reset',
        userId: 'user',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
      });

      expect(query.mock.calls[2][1]).toEqual([3]);
      expect(query.mock.calls[2][0]).toContain(
        'ORDER BY expires_at DESC, created_at DESC',
      );
    });

    it('stores the fingerprint of a reset token', async () => {
      const { store, query } = createStore();

      await store.saveEmailToken({
        id: 'token',
        purpose: 'password-reset',
        userId: 'user',
        email: 'ada@example.com',
        fingerprint: 'digest',
        createdAt,
        expiresAt,
      });

      expect(query.mock.calls[0][1]).toEqual([
        'token',
        'password-reset',
        'user',
        'ada@example.com',
        'digest',
        createdAt,
        expiresAt,
      ]);
    });

    it('consumes a token of the asked purpose', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[row], 1]);

      await expect(
        store.consumeEmailToken('token', 'password-reset'),
      ).resolves.toEqual({
        id: 'token',
        purpose: 'password-reset',
        userId: 'user',
        email: 'ada@example.com',
        fingerprint: 'digest',
        createdAt,
        expiresAt,
      });
      expect(query.mock.calls[0][1]).toEqual(['token', 'password-reset']);
    });

    it('leaves a consumed token without fingerprint bare', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ ...row, fingerprint: null }], 1]);

      await expect(
        store.consumeEmailToken('token', 'email-verification'),
      ).resolves.toEqual({
        id: 'token',
        purpose: 'password-reset',
        userId: 'user',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
      });
    });

    it('reports an unknown token', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[], 0]);

      await expect(
        store.consumeEmailToken('token', 'password-reset'),
      ).resolves.toBeUndefined();
    });

    it('deletes the user tokens of one purpose', async () => {
      const { store, query } = createStore();

      await store.deleteUserEmailTokens('user', 'password-reset');

      expect(query.mock.calls[0][1]).toEqual(['user', 'password-reset']);
    });
  });

  describe('magic links', () => {
    const row = {
      id: 'link',
      email: 'ada@example.com',
      created_at: createdAt,
      expires_at: expiresAt,
      redirect_to: '/orders',
    };

    it('stores a link, then drops the expired and the over-cap ones', async () => {
      const { store, query } = createStore(5);

      await store.saveMagicLink({
        id: 'link',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
        redirectTo: '/orders',
      });

      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0][1]).toEqual([
        'link',
        'ada@example.com',
        createdAt,
        expiresAt,
        '/orders',
      ]);
      expect(query.mock.calls[1][1]).toEqual([createdAt]);
      expect(query.mock.calls[2][1]).toEqual([5]);
    });

    it('stores a link without a redirect path', async () => {
      const { store, query } = createStore();

      await store.saveMagicLink({
        id: 'link',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
      });

      expect(query.mock.calls[0][1]).toEqual([
        'link',
        'ada@example.com',
        createdAt,
        expiresAt,
        null,
      ]);
    });

    it('consumes a link with its redirect path', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[row], 1]);

      await expect(store.consumeMagicLink('link')).resolves.toEqual({
        id: 'link',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
        redirectTo: '/orders',
      });
    });

    it('leaves a consumed link without redirect bare, and reports an unknown one', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ ...row, redirect_to: null }], 1]);

      await expect(store.consumeMagicLink('link')).resolves.toEqual({
        id: 'link',
        email: 'ada@example.com',
        createdAt,
        expiresAt,
      });

      query.mockResolvedValueOnce([[], 0]);

      await expect(store.consumeMagicLink('missing')).resolves.toBeUndefined();
    });
  });

  describe('magic link codes', () => {
    const record = {
      id: 'code',
      key: 'key',
      hash: 'hash',
      linkId: 'link',
      email: 'ada@example.com',
      attempts: 0,
      createdAt,
      expiresAt,
    };
    const row = {
      id: 'code',
      key: 'key',
      hash: 'hash',
      link_id: 'link',
      email: 'ada@example.com',
      attempts: 0,
      created_at: createdAt,
      expires_at: expiresAt,
    };

    it('stores a code under the address cap, after trimming the table', async () => {
      const { store, query } = createStore(5);
      query.mockResolvedValue([{ count: '1' }]);

      await expect(store.saveMagicLinkCode(record, 3)).resolves.toBe(true);

      expect(query).toHaveBeenCalledTimes(5);
      expect(query.mock.calls[0][0]).toContain('pg_advisory_xact_lock');
      expect(query.mock.calls[0][1]).toEqual(['magic_link_codes']);
      expect(query.mock.calls[1][1]).toEqual([
        'code',
        'key',
        'hash',
        'link',
        'ada@example.com',
        0,
        createdAt,
        expiresAt,
      ]);
      expect(query.mock.calls[3][1]).toEqual([5]);
      expect(query.mock.calls[4][1]).toEqual(['ada@example.com']);
    });

    it('deletes a code past the address cap and reports it', async () => {
      const { store, query } = createStore();
      query.mockResolvedValue([{ count: '3' }]);

      await expect(store.saveMagicLinkCode(record, 2)).resolves.toBe(false);

      expect(query).toHaveBeenCalledTimes(6);
      expect(query.mock.calls[5][1]).toEqual(['code']);
    });

    it('counts a guess on every code of the key', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ ...row, attempts: 2 }], 1]);

      await expect(store.attemptMagicLinkCodes('key')).resolves.toEqual([
        { ...record, attempts: 2 },
      ]);
      expect(query.mock.calls[0][0]).toContain('SET attempts = attempts + 1');
      expect(query.mock.calls[0][1]).toEqual(['key']);
    });

    it('reports a key without codes, and deletes a code by id', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[], 0]);

      await expect(store.attemptMagicLinkCodes('key')).resolves.toEqual([]);

      await store.deleteMagicLinkCode('code');

      expect(query.mock.calls[1][1]).toEqual(['code']);
    });
  });

  describe('handoffs', () => {
    const record = {
      id: 'handoff',
      userId: 'user',
      codeChallenge: 'challenge',
      method: 'magic-link',
      createdAt,
      expiresAt,
    };
    const row = {
      id: 'handoff',
      user_id: 'user',
      code_challenge: 'challenge',
      method: 'magic-link',
      created_at: createdAt,
      expires_at: expiresAt,
    };

    it('stores a handoff, then drops the expired and the over-cap ones', async () => {
      const { store, query } = createStore(2);

      await store.saveHandoff(record);

      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0][1]).toEqual([
        'handoff',
        'user',
        'challenge',
        'magic-link',
        createdAt,
        expiresAt,
      ]);
      expect(query.mock.calls[2][1]).toEqual([2]);
    });

    it('reads a handoff without taking it', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([row]);

      await expect(store.getHandoff('handoff')).resolves.toEqual(record);
    });

    it('consumes a handoff once, and leaves its missing method out', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ ...row, method: null }], 1]);

      await expect(store.consumeHandoff('handoff')).resolves.toEqual({
        id: 'handoff',
        userId: 'user',
        codeChallenge: 'challenge',
        createdAt,
        expiresAt,
      });

      query.mockResolvedValueOnce([[], 0]);

      await expect(store.consumeHandoff('handoff')).resolves.toBeUndefined();
    });
  });

  describe('OIDC logins', () => {
    const transaction = {
      state: 'state',
      provider: 'google',
      codeVerifier: 'verifier',
      nonce: 'nonce',
      redirectTo: '/orders',
      createdAt,
      expiresAt,
      link: { userId: 'user', sessionId: 'session' },
    };
    const row = {
      state: 'state',
      provider: 'google',
      code_verifier: 'verifier',
      nonce: 'nonce',
      redirect_to: '/orders',
      link_user_id: 'user',
      link_session_id: 'session',
      created_at: createdAt,
      expires_at: expiresAt,
    };

    it('stores a login, then drops the expired and the over-cap ones', async () => {
      const { store, query } = createStore(4);

      await store.saveOidcState(transaction);

      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0][1]).toEqual([
        'state',
        'google',
        'verifier',
        'nonce',
        '/orders',
        'user',
        'session',
        createdAt,
        expiresAt,
      ]);
      expect(query.mock.calls[1][1]).toEqual([createdAt]);
      expect(query.mock.calls[2][1]).toEqual([4]);
      // `oidc_logins` is keyed by `state`, unlike the other pending tables.
      expect(query.mock.calls[2][0]).toContain('state IN');
      expect(query.mock.calls[2][0]).not.toContain('id IN');
    });

    it('stores a sign-in login without the optional columns', async () => {
      const { store, query } = createStore();

      await store.saveOidcState({
        state: 'state',
        provider: 'google',
        codeVerifier: 'verifier',
        createdAt,
        expiresAt,
      });

      expect(query.mock.calls[0][1]).toEqual([
        'state',
        'google',
        'verifier',
        null,
        null,
        null,
        null,
        createdAt,
        expiresAt,
      ]);
    });

    it('consumes a login with its link flow', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[row], 1]);

      await expect(store.consumeOidcState('state')).resolves.toEqual(
        transaction,
      );
    });

    it('leaves a login without its optional columns bare, and reports an unknown state', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([
        [
          {
            ...row,
            nonce: null,
            redirect_to: null,
            link_user_id: null,
            link_session_id: null,
          },
        ],
        1,
      ]);

      await expect(store.consumeOidcState('state')).resolves.toEqual({
        state: 'state',
        provider: 'google',
        codeVerifier: 'verifier',
        createdAt,
        expiresAt,
      });

      query.mockResolvedValueOnce([[], 0]);

      await expect(store.consumeOidcState('missing')).resolves.toBeUndefined();
    });
  });

  describe('passkeys', () => {
    const passkey = {
      id: 'credential',
      userId: 'user',
      userHandle: 'handle',
      publicKey: 'public-key',
      algorithm: 'ES256' as const,
      counter: 3,
      transports: ['internal'],
      createdAt,
      lastUsedAt: usedAt,
    };
    const passkeyRow = {
      id: 'credential',
      user_id: 'user',
      user_handle: 'handle',
      public_key: 'public-key',
      algorithm: 'ES256' as const,
      counter: '3',
      transports: ['internal'],
      created_at: createdAt,
      last_used_at: usedAt,
    };
    const challenge = {
      id: 'challenge',
      type: 'registration' as const,
      userId: 'user',
      userHandle: 'handle',
      createdAt,
      expiresAt,
    };
    const challengeRow = {
      id: 'challenge',
      type: 'registration' as const,
      user_id: 'user',
      user_handle: 'handle',
      created_at: createdAt,
      expires_at: expiresAt,
    };

    it('stores a challenge, then drops the expired and the over-cap ones', async () => {
      const { store, query } = createStore(2);

      await store.savePasskeyChallenge(challenge);

      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0][1]).toEqual([
        'challenge',
        'registration',
        'user',
        'handle',
        createdAt,
        expiresAt,
      ]);
      expect(query.mock.calls[2][1]).toEqual([2]);
    });

    it('stores an authentication challenge without a user', async () => {
      const { store, query } = createStore();

      await store.savePasskeyChallenge({
        id: 'challenge',
        type: 'authentication',
        createdAt,
        expiresAt,
      });

      expect(query.mock.calls[0][1]).toEqual([
        'challenge',
        'authentication',
        null,
        null,
        createdAt,
        expiresAt,
      ]);
    });

    it('consumes a challenge with its user, and reports an unknown one', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[challengeRow], 1]);

      await expect(store.consumePasskeyChallenge('challenge')).resolves.toEqual(
        challenge,
      );

      query.mockResolvedValueOnce([[], 0]);

      await expect(
        store.consumePasskeyChallenge('missing'),
      ).resolves.toBeUndefined();
    });

    it('leaves a challenge without a user bare', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([
        [
          {
            ...challengeRow,
            type: 'authentication',
            user_id: null,
            user_handle: null,
          },
        ],
        1,
      ]);

      await expect(store.consumePasskeyChallenge('challenge')).resolves.toEqual(
        {
          id: 'challenge',
          type: 'authentication',
          createdAt,
          expiresAt,
        },
      );
    });

    it('stores a passkey with its transports and counter', async () => {
      const { store, query } = createStore();

      await store.savePasskey(passkey);

      expect(query.mock.calls[0][1]).toEqual([
        'credential',
        'user',
        'handle',
        'public-key',
        'ES256',
        3,
        ['internal'],
        createdAt,
        usedAt,
      ]);
    });

    it('reads a passkey, turning the bigint counter back into a number', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([passkeyRow]);

      await expect(store.getPasskey('credential')).resolves.toEqual(passkey);
    });

    it('leaves a passkey without transports and last use bare', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([
        { ...passkeyRow, transports: null, last_used_at: null },
      ]);

      await expect(store.getPasskey('credential')).resolves.toEqual({
        id: 'credential',
        userId: 'user',
        userHandle: 'handle',
        publicKey: 'public-key',
        algorithm: 'ES256',
        counter: 3,
        createdAt,
      });
    });

    it("lists a user's passkeys", async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([passkeyRow]);

      await expect(store.listUserPasskeys('user')).resolves.toEqual([passkey]);
    });

    it('touches a passkey only when its counter goes up', async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ id: 'credential' }], 1]);

      await expect(store.touchPasskey('credential', 4, usedAt)).resolves.toBe(
        true,
      );
      expect(query.mock.calls[0][1]).toEqual(['credential', 4, usedAt]);

      query.mockResolvedValueOnce([[], 0]);

      await expect(store.touchPasskey('credential', 4, usedAt)).resolves.toBe(
        false,
      );
    });

    it("deletes only the owner's passkey", async () => {
      const { store, query } = createStore();
      query.mockResolvedValueOnce([[{ id: 'credential' }], 1]);

      await expect(store.deletePasskey('credential', 'user')).resolves.toBe(
        true,
      );
      expect(query.mock.calls[0][1]).toEqual(['credential', 'user']);

      query.mockResolvedValueOnce([[], 0]);

      await expect(store.deletePasskey('credential', 'other')).resolves.toBe(
        false,
      );
    });
  });
});
