import {
  DataSource,
  type DataSourceOptions,
  type MigrationInterface,
} from 'typeorm';
import { isTypeormEnabled } from '../src/config/index.js';
import { dataSourceOptions } from '../src/typeorm/data-source.js';
import { InitAuth1796880798000 } from '../src/typeorm/migrations/1796880798000-InitAuth.js';
import { AddMfa1796880799000 } from '../src/typeorm/migrations/1796880799000-AddMfa.js';
import { AddMagicLink1796880800000 } from '../src/typeorm/migrations/1796880800000-AddMagicLink.js';
import { AddUserIdentities1796880801000 } from '../src/typeorm/migrations/1796880801000-AddUserIdentities.js';
import { AddOidcLogin1796880802000 } from '../src/typeorm/migrations/1796880802000-AddOidcLogin.js';
import { AddPasskeys1796880803000 } from '../src/typeorm/migrations/1796880803000-AddPasskeys.js';
import { AddApiKeys1796880804000 } from '../src/typeorm/migrations/1796880804000-AddApiKeys.js';
import { AddPasswordChangedAt1796880805000 } from '../src/typeorm/migrations/1796880805000-AddPasswordChangedAt.js';
import { SecurityEvents1796880806000 } from '../src/typeorm/migrations/1796880806000-SecurityEvents.js';
import { AddUserLocale1796880807000 } from '../src/typeorm/migrations/1796880807000-AddUserLocale.js';
import { AddUserSecurityFields1796880808000 } from '../src/typeorm/migrations/1796880808000-AddUserSecurityFields.js';
import { BackfillUserSecurityFields1796880809000 } from '../src/typeorm/migrations/1796880809000-BackfillUserSecurityFields.js';
import { AddApiKeyMetadata1796880810000 } from '../src/typeorm/migrations/1796880810000-AddApiKeyMetadata.js';
import { IndexUserListing1796880811000 } from '../src/typeorm/migrations/1796880811000-IndexUserListing.js';

/** Where the suite builds its schema, apart from the app's tables. */
const SCHEMA = 'auth_migrations_test';

/** Every migration, oldest first, as TypeORM runs them. */
const migrations: (new () => MigrationInterface)[] = [
  InitAuth1796880798000,
  AddMfa1796880799000,
  AddMagicLink1796880800000,
  AddUserIdentities1796880801000,
  AddOidcLogin1796880802000,
  AddPasskeys1796880803000,
  AddApiKeys1796880804000,
  AddPasswordChangedAt1796880805000,
  SecurityEvents1796880806000,
  AddUserLocale1796880807000,
  AddUserSecurityFields1796880808000,
  BackfillUserSecurityFields1796880809000,
  AddApiKeyMetadata1796880810000,
  IndexUserListing1796880811000,
];

/**
 * The migrations a release already ran, before the Phase 5 fields and
 * backfills. The seeded case stops here, writes rows the old app would have,
 * then lets the remaining migrations run over them.
 */
const beforeSecurityFields = migrations.slice(0, 10);
const securityFields = migrations.slice(10);

/** The app's connection, pointed at the suite's schema. */
const testOptions = (
  subset: (new () => MigrationInterface)[],
): DataSourceOptions => {
  const options = dataSourceOptions() as DataSourceOptions & {
    extra?: Record<string, unknown>;
  };

  return {
    ...options,
    schema: SCHEMA,
    entities: [],
    migrations: subset,
    // Unqualified DDL (the migrations write no schema) lands in the suite's
    // schema instead of the app's.
    extra: { ...options.extra, options: `-c search_path=${SCHEMA}` },
  } as DataSourceOptions;
};

const createDataSource = (
  subset: (new () => MigrationInterface)[],
): DataSource => new DataSource(testOptions(subset));

/** A connection outside the suite's schema, to create and drop it. */
const connectAdmin = async (): Promise<DataSource> => {
  const options = dataSourceOptions() as DataSourceOptions;

  if (options.type !== 'postgres') {
    throw new Error('The migration suite needs PostgreSQL.');
  }

  const admin = new DataSource({
    ...options,
    entities: [],
    migrations: [],
  });
  await admin.initialize();

  return admin;
};

const resetSchema = async (): Promise<void> => {
  const admin = await connectAdmin();

  try {
    await admin.query(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
    await admin.query(`CREATE SCHEMA "${SCHEMA}"`);
  } finally {
    await admin.destroy();
  }
};

const dropSchema = async (): Promise<void> => {
  const admin = await connectAdmin();

  try {
    await admin.query(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  } finally {
    await admin.destroy();
  }
};

const tableNames = async (dataSource: DataSource): Promise<string[]> => {
  const rows = await dataSource.query<{ table_name: string }[]>(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = $1
      ORDER BY table_name`,
    [SCHEMA],
  );

  return rows.map((row) => row.table_name);
};

const columnNames = async (
  dataSource: DataSource,
  table: string,
): Promise<string[]> => {
  const rows = await dataSource.query<{ column_name: string }[]>(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2
      ORDER BY ordinal_position`,
    [SCHEMA, table],
  );

  return rows.map((row) => row.column_name);
};

const indexNames = async (
  dataSource: DataSource,
  table: string,
): Promise<string[]> => {
  const rows = await dataSource.query<{ indexname: string }[]>(
    `SELECT indexname
       FROM pg_indexes
      WHERE schemaname = $1 AND tablename = $2
      ORDER BY indexname`,
    [SCHEMA, table],
  );

  return rows.map((row) => row.indexname);
};

const columnDefault = async (
  dataSource: DataSource,
  table: string,
  column: string,
): Promise<string | null> => {
  const rows = await dataSource.query<{ column_default: string | null }[]>(
    `SELECT column_default
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2 AND column_name = $3`,
    [SCHEMA, table, column],
  );

  return rows[0]?.column_default ?? null;
};

const undoEveryMigration = async (
  dataSource: DataSource,
  count: number,
): Promise<void> => {
  for (let undone = 0; undone < count; undone += 1) {
    await dataSource.undoLastMigration();
  }
};

describe.skipIf(!isTypeormEnabled())('migrations (e2e)', () => {
  beforeEach(resetSchema);

  afterAll(dropSchema);

  it('applies every migration to an empty database and reverts it cleanly', async () => {
    const dataSource = createDataSource(migrations);
    await dataSource.initialize();

    try {
      expect(await tableNames(dataSource)).toEqual([]);

      const applied = await dataSource.runMigrations();

      expect(applied.map((migration) => migration.name)).toEqual(
        migrations.map((migration) => new migration().name),
      );
      expect(await tableNames(dataSource)).toEqual(
        expect.arrayContaining([
          'api_keys',
          'users',
          'sessions',
          'security_events',
        ]),
      );

      expect(await columnNames(dataSource, 'users')).toEqual(
        expect.arrayContaining([
          'locale',
          'password_changed_at',
          'last_login_at',
          'disabled_at',
          'email_verified_at',
        ]),
      );
      expect(await columnNames(dataSource, 'api_keys')).toEqual(
        expect.arrayContaining([
          'name',
          'scopes',
          'last_used_at',
          'revoked_at',
        ]),
      );
      expect(await indexNames(dataSource, 'users')).toEqual(
        expect.arrayContaining(['users_email_key', 'users_created_at_id_idx']),
      );

      // A second run has nothing left to apply.
      expect(await dataSource.runMigrations()).toEqual([]);

      await undoEveryMigration(dataSource, migrations.length);

      // TypeORM keeps its own ledger; every table the app owns is gone.
      expect(await tableNames(dataSource)).toEqual(['migrations']);
    } finally {
      await dataSource.destroy();
    }
  });

  it('backfills rows written before the security fields existed', async () => {
    const verifiedId = '11111111-1111-4111-8111-111111111111';
    const unverifiedId = '22222222-2222-4222-8222-222222222222';
    const updatedAt = new Date('2026-01-02T03:04:05.000Z');

    const early = createDataSource(beforeSecurityFields);
    await early.initialize();

    try {
      await early.runMigrations();
      await early.query(
        `INSERT INTO users (id, email, email_verified, updated_at)
         VALUES ($1, 'verified@example.com', true, $3),
                ($2, 'unverified@example.com', false, $3)`,
        [verifiedId, unverifiedId, updatedAt],
      );
      await early.query(
        `INSERT INTO api_keys (id, user_id, hash, created_at, expires_at)
         VALUES ('key-1', $1, 'digest', $2, $3)`,
        [verifiedId, updatedAt, new Date('2027-01-02T03:04:05.000Z')],
      );
    } finally {
      await early.destroy();
    }

    const late = createDataSource(securityFields);
    await late.initialize();

    try {
      expect(await late.runMigrations()).toHaveLength(securityFields.length);

      const [verified, unverified] = await late.query<
        {
          email: string;
          locale: string | null;
          email_verified_at: Date | null;
          last_login_at: Date | null;
          disabled_at: Date | null;
        }[]
      >(
        `SELECT email, locale, email_verified_at, last_login_at, disabled_at
           FROM users
          ORDER BY email DESC`,
      );

      expect(verified).toMatchObject({
        email: 'verified@example.com',
        locale: 'en',
        last_login_at: null,
        disabled_at: null,
      });
      expect(verified.email_verified_at?.getTime()).toBe(updatedAt.getTime());
      expect(unverified).toMatchObject({
        email: 'unverified@example.com',
        locale: 'en',
        email_verified_at: null,
      });

      const [apiKey] = await late.query<
        {
          name: string | null;
          scopes: string[];
          last_used_at: Date | null;
          revoked_at: Date | null;
        }[]
      >(`SELECT name, scopes, last_used_at, revoked_at FROM api_keys`);

      // The key predates scopes: it keeps the full access it had.
      expect(apiKey).toMatchObject({
        name: null,
        scopes: ['read', 'write'],
        last_used_at: null,
        revoked_at: null,
      });
      expect(await columnDefault(late, 'api_keys', 'scopes')).toContain(
        'read,write',
      );
      expect(await indexNames(late, 'users')).toContain(
        'users_created_at_id_idx',
      );
    } finally {
      await late.destroy();
    }

    const reverting = createDataSource(migrations);
    await reverting.initialize();

    try {
      await undoEveryMigration(
        reverting,
        beforeSecurityFields.length + securityFields.length,
      );

      expect(await tableNames(reverting)).toEqual(['migrations']);
    } finally {
      await reverting.destroy();
    }
  });
});
