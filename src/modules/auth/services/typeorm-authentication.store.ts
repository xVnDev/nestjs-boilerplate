import { Injectable, Optional } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
  type HandoffRecord,
  type HandoffStore,
  type MagicLinkCodeRecord,
  type MagicLinkCodeStore,
  type MagicLinkRecord,
  type MagicLinkStore,
  type MfaStore,
  type OidcStateStore,
  type OidcTransaction,
  type PasskeyAlgorithm,
  type PasskeyChallengeRecord,
  type PasskeyRecord,
  type PasskeyStore,
  type RefreshTokenRecord,
  type RefreshTokenStore,
  type SessionRecord,
  type SessionStore,
  type TotpRecord,
} from '@nestjs/authentication';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';

/** How many pending records each table keeps in total. */
const MAX_PENDING_TOKENS = 10_000;

interface SessionRow {
  id: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
  last_active_at: Date;
  mfa: 'pending' | 'verified' | null;
  metadata: Record<string, unknown> | null;
}

interface RefreshTokenRow {
  id: string;
  family_id: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
  family_expires_at: Date;
  used_at: Date | null;
  claims: Record<string, unknown> | null;
}

interface EmailTokenRow {
  id: string;
  purpose: EmailTokenPurpose;
  user_id: string;
  email: string;
  fingerprint: string | null;
  created_at: Date;
  expires_at: Date;
}

interface MagicLinkRow {
  id: string;
  email: string;
  created_at: Date;
  expires_at: Date;
  redirect_to: string | null;
}

interface MagicLinkCodeRow {
  id: string;
  key: string;
  hash: string;
  link_id: string;
  email: string;
  attempts: number;
  created_at: Date;
  expires_at: Date;
}

interface HandoffRow {
  id: string;
  user_id: string;
  code_challenge: string;
  method: string | null;
  created_at: Date;
  expires_at: Date;
}

interface OidcLoginRow {
  state: string;
  provider: string;
  code_verifier: string;
  nonce: string | null;
  redirect_to: string | null;
  link_user_id: string | null;
  link_session_id: string | null;
  created_at: Date;
  expires_at: Date;
}

interface IdRow {
  id: string;
}

interface PasskeyRow {
  id: string;
  user_id: string;
  user_handle: string;
  public_key: string;
  algorithm: PasskeyAlgorithm;
  // `bigint` arrives as a string: an unsigned 32-bit counter overflows int4.
  counter: string;
  transports: string[] | null;
  created_at: Date;
  last_used_at: Date | null;
}

interface PasskeyChallengeRow {
  id: string;
  type: 'registration' | 'authentication';
  user_id: string | null;
  user_handle: string | null;
  created_at: Date;
  expires_at: Date;
}

interface MfaAuthenticatorRow {
  user_id: string;
  secret: string;
  confirmed: boolean;
  pending_secret: string | null;
  last_used_step: number | null;
}

interface CountRow {
  count: string | number;
}

/** Optional columns come back absent (`undefined`), never `null`. */
const sessionFrom = (row: SessionRow): SessionRecord => ({
  id: row.id,
  userId: row.user_id,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  lastActiveAt: row.last_active_at,
  ...(row.mfa ? { mfa: row.mfa } : {}),
  ...(row.metadata ? { metadata: row.metadata } : {}),
});

const refreshTokenFrom = (row: RefreshTokenRow): RefreshTokenRecord => ({
  id: row.id,
  familyId: row.family_id,
  userId: row.user_id,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  familyExpiresAt: row.family_expires_at,
  ...(row.used_at ? { usedAt: row.used_at } : {}),
  ...(row.claims ? { claims: row.claims } : {}),
});

const emailTokenFrom = (row: EmailTokenRow): EmailTokenRecord => ({
  id: row.id,
  purpose: row.purpose,
  userId: row.user_id,
  email: row.email,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  ...(row.fingerprint ? { fingerprint: row.fingerprint } : {}),
});

const magicLinkFrom = (row: MagicLinkRow): MagicLinkRecord => ({
  id: row.id,
  email: row.email,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  ...(row.redirect_to ? { redirectTo: row.redirect_to } : {}),
});

const magicLinkCodeFrom = (row: MagicLinkCodeRow): MagicLinkCodeRecord => ({
  id: row.id,
  key: row.key,
  hash: row.hash,
  linkId: row.link_id,
  email: row.email,
  attempts: row.attempts,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
});

const handoffFrom = (row: HandoffRow): HandoffRecord => ({
  id: row.id,
  userId: row.user_id,
  codeChallenge: row.code_challenge,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  ...(row.method ? { method: row.method } : {}),
});

const oidcLoginFrom = (row: OidcLoginRow): OidcTransaction => ({
  state: row.state,
  provider: row.provider,
  codeVerifier: row.code_verifier,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  ...(row.nonce ? { nonce: row.nonce } : {}),
  ...(row.redirect_to ? { redirectTo: row.redirect_to } : {}),
  ...(row.link_user_id && row.link_session_id
    ? {
        link: {
          userId: row.link_user_id,
          sessionId: row.link_session_id,
        },
      }
    : {}),
});

const passkeyFrom = (row: PasskeyRow): PasskeyRecord => ({
  id: row.id,
  userId: row.user_id,
  userHandle: row.user_handle,
  publicKey: row.public_key,
  algorithm: row.algorithm,
  counter: Number(row.counter),
  createdAt: row.created_at,
  ...(row.transports ? { transports: row.transports } : {}),
  ...(row.last_used_at ? { lastUsedAt: row.last_used_at } : {}),
});

const passkeyChallengeFrom = (
  row: PasskeyChallengeRow,
): PasskeyChallengeRecord => ({
  id: row.id,
  type: row.type,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  ...(row.user_id ? { userId: row.user_id } : {}),
  ...(row.user_handle ? { userHandle: row.user_handle } : {}),
});

const totpFrom = (row: MfaAuthenticatorRow): TotpRecord => ({
  secret: row.secret,
  confirmed: row.confirmed,
  ...(row.pending_secret ? { pendingSecret: row.pending_secret } : {}),
  ...(row.last_used_step !== null ? { lastUsedStep: row.last_used_step } : {}),
});

/**
 * Sessions, refresh-token families, emailed tokens, the pending state of
 * magic-link, handoff and OIDC sign-ins, and passkeys in PostgreSQL.
 *
 * Every method is one statement where the package contract requires
 * atomicity: `markRefreshTokenUsed()` is a conditional update,
 * `deleteSession()` reads the row count of its delete,
 * `consumeEmailToken()`, `consumeMagicLink()`, `consumeHandoff()`,
 * `consumeOidcState()` and `consumePasskeyChallenge()` are
 * `DELETE ... RETURNING`, and `touchPasskey()` writes a counter only when it
 * goes up. A refresh-token family has
 * its own row, so `revokeRefreshTokenFamily()` still covers tokens saved
 * after it: their family reads as revoked when the next refresh checks.
 *
 * Expired sessions, tokens, links, handoffs, logins and passkey challenges
 * are dropped as new ones are saved, so the tables stay bounded without a
 * scheduled job.
 */
@Injectable()
export class TypeOrmAuthenticationStore
  implements
    SessionStore,
    RefreshTokenStore,
    EmailTokenStore,
    MfaStore,
    MagicLinkStore,
    MagicLinkCodeStore,
    HandoffStore,
    OidcStateStore,
    PasskeyStore
{
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    storage: AuthenticationStorage,
    @Optional()
    private readonly maxPendingTokens = MAX_PENDING_TOKENS,
  ) {
    storage.registerSource({
      sessions: this,
      refreshTokens: this,
      emailTokens: this,
      mfa: this,
      magicLinks: this,
      magicLinkCodes: this,
      handoffs: this,
      oidcStates: this,
      passkeys: this,
    });
  }

  // Sessions

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const rows = await this.dataSource.query<SessionRow[]>(
      `SELECT id, user_id, created_at, expires_at, last_active_at, mfa, metadata
         FROM sessions
        WHERE id = $1`,
      [id],
    );

    return rows[0] ? sessionFrom(rows[0]) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO sessions
         (id, user_id, created_at, expires_at, last_active_at, mfa, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        record.id,
        record.userId,
        record.createdAt,
        record.expiresAt,
        record.lastActiveAt,
        record.mfa ?? null,
        record.metadata ?? null,
      ],
    );
    await this.dataSource.query(`DELETE FROM sessions WHERE expires_at <= $1`, [
      record.createdAt,
    ]);
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.dataSource.query(
      `UPDATE sessions
          SET last_active_at = $2
        WHERE id = $1 AND last_active_at < $2`,
      [id, lastActiveAt],
    );
  }

  async deleteSession(id: string): Promise<boolean> {
    // TypeORM answers a DELETE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[IdRow[], number]>(
      `DELETE FROM sessions WHERE id = $1 RETURNING id`,
      [id],
    );

    return rows.length > 0;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.dataSource.query<SessionRow[]>(
      `SELECT id, user_id, created_at, expires_at, last_active_at, mfa, metadata
         FROM sessions
        WHERE user_id = $1
        ORDER BY created_at`,
      [userId],
    );

    return rows.map(sessionFrom);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM sessions WHERE user_id = $1`, [
      userId,
    ]);
  }

  // Refresh tokens

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const rows = await this.dataSource.query<RefreshTokenRow[]>(
      `SELECT id, family_id, user_id, created_at, expires_at,
              family_expires_at, used_at, claims
         FROM refresh_tokens
        WHERE id = $1`,
      [id],
    );

    return rows[0] ? refreshTokenFrom(rows[0]) : undefined;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO refresh_token_families (id, user_id, created_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO NOTHING`,
      [record.familyId, record.userId, record.createdAt],
    );
    await this.dataSource.query(
      `INSERT INTO refresh_tokens
         (id, family_id, user_id, created_at, expires_at,
          family_expires_at, used_at, claims)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        record.id,
        record.familyId,
        record.userId,
        record.createdAt,
        record.expiresAt,
        record.familyExpiresAt,
        record.usedAt ?? null,
        record.claims ?? null,
      ],
    );
    await this.dataSource.query(
      `DELETE FROM refresh_tokens WHERE family_expires_at <= $1`,
      [record.createdAt],
    );
    await this.dataSource.query(
      `DELETE FROM refresh_token_families f
        WHERE NOT EXISTS (
          SELECT 1 FROM refresh_tokens t WHERE t.family_id = f.id
        )`,
    );
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    // TypeORM answers an UPDATE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[IdRow[], number]>(
      `UPDATE refresh_tokens
          SET used_at = $2
        WHERE id = $1 AND used_at IS NULL
        RETURNING id`,
      [id, at],
    );

    return rows.length > 0;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const rows = await this.dataSource.query<{ user_id: string }[]>(
      `SELECT user_id FROM refresh_tokens WHERE family_id = $1 LIMIT 1`,
      [familyId],
    );

    if (rows.length === 0) {
      return;
    }

    await this.dataSource.query(
      `INSERT INTO refresh_token_families (id, user_id, created_at, revoked)
       VALUES ($1, $2, now(), true)
       ON CONFLICT (id) DO UPDATE SET revoked = true`,
      [familyId, rows[0].user_id],
    );
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const rows = await this.dataSource.query<{ revoked: boolean }[]>(
      `SELECT revoked FROM refresh_token_families WHERE id = $1`,
      [familyId],
    );

    return rows[0]?.revoked ?? false;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO refresh_token_families (id, user_id, created_at, revoked)
       SELECT DISTINCT family_id, user_id, now(), true
         FROM refresh_tokens
        WHERE user_id = $1
       ON CONFLICT (id) DO UPDATE SET revoked = true`,
      [userId],
    );
  }

  // Emailed tokens

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO email_tokens
         (id, purpose, user_id, email, fingerprint, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        record.id,
        record.purpose,
        record.userId,
        record.email,
        record.fingerprint ?? null,
        record.createdAt,
        record.expiresAt,
      ],
    );
    await this.trimPending('email_tokens', record.createdAt);
  }

  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    // TypeORM answers a DELETE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[EmailTokenRow[], number]>(
      `DELETE FROM email_tokens
        WHERE id = $1 AND purpose = $2
        RETURNING id, purpose, user_id, email, fingerprint, created_at, expires_at`,
      [id, purpose],
    );

    return rows[0] ? emailTokenFrom(rows[0]) : undefined;
  }

  async deleteUserEmailTokens(
    userId: string,
    purpose: EmailTokenPurpose,
  ): Promise<void> {
    await this.dataSource.query(
      `DELETE FROM email_tokens WHERE user_id = $1 AND purpose = $2`,
      [userId, purpose],
    );
  }

  // Magic links

  async saveMagicLink(record: MagicLinkRecord): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO magic_links (id, email, created_at, expires_at, redirect_to)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        record.id,
        record.email,
        record.createdAt,
        record.expiresAt,
        record.redirectTo ?? null,
      ],
    );
    await this.trimPending('magic_links', record.createdAt);
  }

  async consumeMagicLink(id: string): Promise<MagicLinkRecord | undefined> {
    // TypeORM answers a DELETE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[MagicLinkRow[], number]>(
      `DELETE FROM magic_links WHERE id = $1
        RETURNING id, email, created_at, expires_at, redirect_to`,
      [id],
    );

    return rows[0] ? magicLinkFrom(rows[0]) : undefined;
  }

  async saveMagicLinkCode(
    record: MagicLinkCodeRecord,
    maxPerEmail: number,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      // Serializes code saves: without the lock, parallel saves count before
      // the others commit, and their global trims can deadlock on each other's
      // rows.
      await manager.query(
        `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
        ['magic_link_codes'],
      );

      await manager.query(
        `INSERT INTO magic_link_codes
           (id, key, hash, link_id, email, attempts, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          record.id,
          record.key,
          record.hash,
          record.linkId,
          record.email,
          record.attempts,
          record.createdAt,
          record.expiresAt,
        ],
      );
      await this.trimPending(
        'magic_link_codes',
        record.createdAt,
        'id',
        manager,
      );

      const rows = await manager.query<CountRow[]>(
        `SELECT COUNT(*)::text AS count
           FROM magic_link_codes
          WHERE email = $1`,
        [record.email],
      );

      if (Number(rows[0]?.count ?? 0) <= maxPerEmail) {
        return true;
      }

      await manager.query(`DELETE FROM magic_link_codes WHERE id = $1`, [
        record.id,
      ]);

      return false;
    });
  }

  async attemptMagicLinkCodes(key: string): Promise<MagicLinkCodeRecord[]> {
    // One UPDATE per key: row locks serialize concurrent guesses, so each
    // caller gets its own count. TypeORM answers it as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[MagicLinkCodeRow[], number]>(
      `UPDATE magic_link_codes
          SET attempts = attempts + 1
        WHERE key = $1
        RETURNING id, key, hash, link_id, email, attempts, created_at, expires_at`,
      [key],
    );

    return rows.map(magicLinkCodeFrom);
  }

  async deleteMagicLinkCode(id: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM magic_link_codes WHERE id = $1`, [
      id,
    ]);
  }

  // Handoffs

  async saveHandoff(record: HandoffRecord): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO handoffs
         (id, user_id, code_challenge, method, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        record.id,
        record.userId,
        record.codeChallenge,
        record.method ?? null,
        record.createdAt,
        record.expiresAt,
      ],
    );
    await this.trimPending('handoffs', record.createdAt);
  }

  async getHandoff(id: string): Promise<HandoffRecord | undefined> {
    const rows = await this.dataSource.query<HandoffRow[]>(
      `SELECT id, user_id, code_challenge, method, created_at, expires_at
         FROM handoffs
        WHERE id = $1`,
      [id],
    );

    return rows[0] ? handoffFrom(rows[0]) : undefined;
  }

  async consumeHandoff(id: string): Promise<HandoffRecord | undefined> {
    // TypeORM answers a DELETE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[HandoffRow[], number]>(
      `DELETE FROM handoffs WHERE id = $1
        RETURNING id, user_id, code_challenge, method, created_at, expires_at`,
      [id],
    );

    return rows[0] ? handoffFrom(rows[0]) : undefined;
  }

  // Sign-ins with an OIDC provider

  async saveOidcState(transaction: OidcTransaction): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO oidc_logins
         (state, provider, code_verifier, nonce, redirect_to, link_user_id,
          link_session_id, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        transaction.state,
        transaction.provider,
        transaction.codeVerifier,
        transaction.nonce ?? null,
        transaction.redirectTo ?? null,
        transaction.link?.userId ?? null,
        transaction.link?.sessionId ?? null,
        transaction.createdAt,
        transaction.expiresAt,
      ],
    );
    await this.trimPending('oidc_logins', transaction.createdAt, 'state');
  }

  async consumeOidcState(state: string): Promise<OidcTransaction | undefined> {
    // TypeORM answers a DELETE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[OidcLoginRow[], number]>(
      `DELETE FROM oidc_logins WHERE state = $1
        RETURNING state, provider, code_verifier, nonce, redirect_to,
                  link_user_id, link_session_id, created_at, expires_at`,
      [state],
    );

    return rows[0] ? oidcLoginFrom(rows[0]) : undefined;
  }

  // Passkeys

  async savePasskeyChallenge(record: PasskeyChallengeRecord): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO passkey_challenges
         (id, type, user_id, user_handle, created_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        record.id,
        record.type,
        record.userId ?? null,
        record.userHandle ?? null,
        record.createdAt,
        record.expiresAt,
      ],
    );
    await this.trimPending('passkey_challenges', record.createdAt);
  }

  async consumePasskeyChallenge(
    id: string,
  ): Promise<PasskeyChallengeRecord | undefined> {
    // TypeORM answers a DELETE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[PasskeyChallengeRow[], number]>(
      `DELETE FROM passkey_challenges WHERE id = $1
        RETURNING id, type, user_id, user_handle, created_at, expires_at`,
      [id],
    );

    return rows[0] ? passkeyChallengeFrom(rows[0]) : undefined;
  }

  async savePasskey(record: PasskeyRecord): Promise<void> {
    // The primary key refuses a credential id that is already taken.
    await this.dataSource.query(
      `INSERT INTO passkeys
         (id, user_id, user_handle, public_key, algorithm, counter, transports,
          created_at, last_used_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        record.id,
        record.userId,
        record.userHandle,
        record.publicKey,
        record.algorithm,
        record.counter,
        record.transports ?? null,
        record.createdAt,
        record.lastUsedAt ?? null,
      ],
    );
  }

  async getPasskey(id: string): Promise<PasskeyRecord | undefined> {
    const rows = await this.dataSource.query<PasskeyRow[]>(
      `SELECT id, user_id, user_handle, public_key, algorithm,
              counter::text AS counter, transports, created_at, last_used_at
         FROM passkeys
        WHERE id = $1`,
      [id],
    );

    return rows[0] ? passkeyFrom(rows[0]) : undefined;
  }

  async listUserPasskeys(userId: string): Promise<PasskeyRecord[]> {
    const rows = await this.dataSource.query<PasskeyRow[]>(
      `SELECT id, user_id, user_handle, public_key, algorithm,
              counter::text AS counter, transports, created_at, last_used_at
         FROM passkeys
        WHERE user_id = $1
        ORDER BY created_at, id`,
      [userId],
    );

    return rows.map(passkeyFrom);
  }

  async touchPasskey(
    id: string,
    counter: number,
    usedAt: Date,
  ): Promise<boolean> {
    // One conditional write, so of two answers with counters 6 and 5 the
    // lower one loses whichever arrives first, or 6 could be replayed.
    // TypeORM answers an UPDATE with RETURNING as `[rows, rowCount]`.
    const [rows] = await this.dataSource.query<[IdRow[], number]>(
      `UPDATE passkeys
          SET counter = $2, last_used_at = $3
        WHERE id = $1
          AND (counter < $2 OR (counter = 0 AND $2 = 0))
        RETURNING id`,
      [id, counter, usedAt],
    );

    return rows.length > 0;
  }

  async deletePasskey(id: string, userId: string): Promise<boolean> {
    const [rows] = await this.dataSource.query<[IdRow[], number]>(
      `DELETE FROM passkeys WHERE id = $1 AND user_id = $2 RETURNING id`,
      [id, userId],
    );

    return rows.length > 0;
  }

  // MFA

  async getTotp(userId: string): Promise<TotpRecord | undefined> {
    const rows = await this.dataSource.query<MfaAuthenticatorRow[]>(
      `SELECT user_id, secret, confirmed, pending_secret, last_used_step
         FROM mfa_authenticators
        WHERE user_id = $1`,
      [userId],
    );

    return rows[0] ? totpFrom(rows[0]) : undefined;
  }

  async saveTotp(userId: string, record: TotpRecord | null): Promise<void> {
    if (record === null) {
      await this.dataSource.query(
        `DELETE FROM mfa_authenticators WHERE user_id = $1`,
        [userId],
      );
      return;
    }

    await this.dataSource.query(
      `INSERT INTO mfa_authenticators
         (user_id, secret, confirmed, pending_secret, last_used_step)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE SET
         secret = EXCLUDED.secret,
         confirmed = EXCLUDED.confirmed,
         pending_secret = EXCLUDED.pending_secret,
         last_used_step = GREATEST(mfa_authenticators.last_used_step, EXCLUDED.last_used_step)`,
      [
        userId,
        record.secret,
        record.confirmed,
        record.pendingSecret ?? null,
        record.lastUsedStep ?? null,
      ],
    );
  }

  async claimTotpStep(userId: string, step: number): Promise<boolean> {
    const [rows] = await this.dataSource.query<[IdRow[], number]>(
      `UPDATE mfa_authenticators
          SET last_used_step = $2
        WHERE user_id = $1
          AND (last_used_step IS NULL OR last_used_step < $2)
        RETURNING user_id AS id`,
      [userId, step],
    );

    return rows.length > 0;
  }

  async saveRecoveryCodes(userId: string, hashes: string[]): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`DELETE FROM mfa_recovery_codes WHERE user_id = $1`, [
        userId,
      ]);
      for (const code_hash of hashes) {
        await manager.query(
          `INSERT INTO mfa_recovery_codes (user_id, code_hash)
           VALUES ($1, $2)
           ON CONFLICT (user_id, code_hash) DO NOTHING`,
          [userId, code_hash],
        );
      }
    });
  }

  async consumeRecoveryCode(userId: string, hash: string): Promise<boolean> {
    const [rows] = await this.dataSource.query<[IdRow[], number]>(
      `DELETE FROM mfa_recovery_codes
        WHERE user_id = $1 AND code_hash = $2
        RETURNING user_id AS id`,
      [userId, hash],
    );

    return rows.length > 0;
  }

  async countRecoveryCodes(userId: string): Promise<number> {
    const rows = await this.dataSource.query<CountRow[]>(
      `SELECT COUNT(*)::text AS count
         FROM mfa_recovery_codes
        WHERE user_id = $1`,
      [userId],
    );

    return Number(rows[0]?.count ?? 0);
  }

  async recordMfaFailure(
    userId: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    // Insert then count in sequence; both run against the same DB clock
    // boundary (now/windowMs provided by the caller) so the result is
    // deterministic for the contract's window.
    await this.dataSource.query(
      `INSERT INTO mfa_failures (user_id, failed_at)
       VALUES ($1, to_timestamp($2::bigint / 1000.0))`,
      [userId, String(now)],
    );

    const rows = await this.dataSource.query<CountRow[]>(
      `SELECT COUNT(*)::text AS count
         FROM mfa_failures
        WHERE user_id = $1 AND failed_at > to_timestamp($2::bigint / 1000.0)`,
      [userId, String(now - windowMs)],
    );

    // Opportunistic cleanup of stale rows for this user.
    await this.dataSource.query(
      `DELETE FROM mfa_failures WHERE user_id = $1 AND failed_at <= to_timestamp($2::bigint / 1000.0)`,
      [userId, String(now - windowMs)],
    );

    return Number(rows[0]?.count ?? 0);
  }

  async countMfaFailures(
    userId: string,
    windowMs: number,
    now: number,
  ): Promise<number> {
    const rows = await this.dataSource.query<CountRow[]>(
      `SELECT COUNT(*)::text AS count
         FROM mfa_failures
        WHERE user_id = $1 AND failed_at > to_timestamp($2::bigint / 1000.0)`,
      [userId, String(now - windowMs)],
    );

    return Number(rows[0]?.count ?? 0);
  }

  async clearMfaFailures(userId: string): Promise<void> {
    await this.dataSource.query(`DELETE FROM mfa_failures WHERE user_id = $1`, [
      userId,
    ]);
  }

  /**
   * Deletes what expired by `now`, and past `maxPendingTokens`, what expires
   * first: the cap every pending-state table shares. `oidc_logins` is keyed by
   * its `state` instead of an `id`; every other pending-state table has `id`.
   */
  private async trimPending(
    table:
      | 'email_tokens'
      | 'magic_links'
      | 'magic_link_codes'
      | 'handoffs'
      | 'oidc_logins'
      | 'passkey_challenges',
    now: Date,
    keyColumn: 'id' | 'state' = 'id',
    manager?: EntityManager,
  ): Promise<void> {
    const query = (sql: string, parameters: unknown[]) =>
      manager
        ? manager.query(sql, parameters)
        : this.dataSource.query(sql, parameters);

    await query(`DELETE FROM ${table} WHERE expires_at <= $1`, [now]);
    await query(
      `DELETE FROM ${table}
        WHERE ${keyColumn} IN (
          SELECT ${keyColumn} FROM ${table}
           ORDER BY expires_at DESC, created_at DESC, ctid DESC, ${keyColumn} DESC
           OFFSET $1
        )`,
      [this.maxPendingTokens],
    );
  }
}
