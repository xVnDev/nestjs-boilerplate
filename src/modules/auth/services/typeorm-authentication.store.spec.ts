import type { AuthenticationStorage } from '@nestjs/authentication';
import type { DataSource } from 'typeorm';
import { TypeOrmAuthenticationStore } from './typeorm-authentication.store.js';

const createStore = (maxPendingEmailTokens?: number) => {
  // A SELECT answers its rows; a DELETE or UPDATE with RETURNING answers
  // `[rows, rowCount]`, so the tests of those say so.
  const query = vi.fn().mockResolvedValue([]);
  const registerSource = vi.fn();
  const dataSource = { query } as unknown as DataSource;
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
});
