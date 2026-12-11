import { Injectable, Optional } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
  type RefreshTokenRecord,
  type RefreshTokenStore,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** How many pending emailed tokens the store keeps in total. */
const MAX_PENDING_EMAIL_TOKENS = 10_000;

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

interface IdRow {
  id: string;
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

/**
 * Sessions, refresh-token families and emailed tokens in PostgreSQL.
 *
 * Every method is one statement where the package contract requires
 * atomicity: `markRefreshTokenUsed()` is a conditional update,
 * `deleteSession()` reads the row count of its delete, and
 * `consumeEmailToken()` is `DELETE ... RETURNING`. A refresh-token family has
 * its own row, so `revokeRefreshTokenFamily()` still covers tokens saved
 * after it: their family reads as revoked when the next refresh checks.
 *
 * Expired sessions, tokens and families are dropped as new ones are saved, so
 * the tables stay bounded without a scheduled job.
 */
@Injectable()
export class TypeOrmAuthenticationStore
  implements SessionStore, RefreshTokenStore, EmailTokenStore
{
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    storage: AuthenticationStorage,
    @Optional()
    private readonly maxPendingEmailTokens = MAX_PENDING_EMAIL_TOKENS,
  ) {
    storage.registerSource({
      sessions: this,
      refreshTokens: this,
      emailTokens: this,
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
    await this.dataSource.query(
      `DELETE FROM email_tokens WHERE expires_at <= $1`,
      [record.createdAt],
    );
    await this.dataSource.query(
      `DELETE FROM email_tokens
        WHERE id IN (
          SELECT id FROM email_tokens
           ORDER BY expires_at DESC, created_at DESC, id DESC
           OFFSET $1
        )`,
      [this.maxPendingEmailTokens],
    );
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
}
