import type { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { isTypeormEnabled } from '../src/config/index.js';
import { TypeOrmAuthenticationStore } from '../src/modules/auth/services/typeorm-authentication.store.js';
import { dataSourceOptions } from '../src/typeorm/data-source.js';

/** Where the contract suite keeps its schema, apart from the app's tables. */
const SCHEMA = 'auth_store_contract';

/**
 * The pending-token cap the suite checks. It has to hold the four tokens the
 * purpose case saves at once, while the cap case saves `MAX_PENDING + 2`.
 */
const MAX_PENDING = 4;

/**
 * The app's connection with a search path of its own.
 *
 * The package's contract uses `user-<uuid>` ids, which the app's `uuid`
 * columns (and the foreign keys to `users`) refuse. This schema stores those
 * ids as `text`, so the suite checks the store's SQL as published instead of
 * a rewritten copy of it.
 */
const contractOptions = (): DataSourceOptions => {
  const options = dataSourceOptions() as DataSourceOptions & {
    extra?: Record<string, unknown>;
  };

  return {
    ...options,
    entities: [],
    migrations: [],
    migrationsRun: false,
    synchronize: false,
    extra: { ...options.extra, options: `-c search_path=${SCHEMA}` },
  };
};

const createTables = async (dataSource: DataSource): Promise<void> => {
  await dataSource.query(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
  await dataSource.query(`CREATE SCHEMA "${SCHEMA}"`);

  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."sessions" (
      "id" character varying(64) NOT NULL,
      "user_id" text NOT NULL,
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      "last_active_at" timestamptz NOT NULL,
      "mfa" character varying(16),
      "metadata" jsonb,
      CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."refresh_token_families" (
      "id" character varying(64) NOT NULL,
      "user_id" text NOT NULL,
      "revoked" boolean NOT NULL DEFAULT false,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "refresh_token_families_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."refresh_tokens" (
      "id" character varying(64) NOT NULL,
      "family_id" character varying(64) NOT NULL,
      "user_id" text NOT NULL,
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      "family_expires_at" timestamptz NOT NULL,
      "used_at" timestamptz,
      "claims" jsonb,
      CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."email_tokens" (
      "id" character varying(64) NOT NULL,
      "purpose" character varying(32) NOT NULL,
      "user_id" text NOT NULL,
      "email" character varying(320) NOT NULL,
      "fingerprint" character varying(64),
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      CONSTRAINT "email_tokens_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."magic_links" (
      "id" character varying(64) NOT NULL,
      "email" character varying(320) NOT NULL,
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      "redirect_to" text,
      CONSTRAINT "magic_links_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."magic_link_codes" (
      "id" character varying(64) NOT NULL,
      "key" character varying(64) NOT NULL,
      "hash" character varying(64) NOT NULL,
      "link_id" character varying(64) NOT NULL,
      "email" character varying(320) NOT NULL,
      "attempts" integer NOT NULL DEFAULT 0,
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      CONSTRAINT "magic_link_codes_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."handoffs" (
      "id" character varying(64) NOT NULL,
      "user_id" text NOT NULL,
      "code_challenge" character varying(255) NOT NULL,
      "method" character varying(64),
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      CONSTRAINT "handoffs_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."oidc_logins" (
      "state" character varying(64) NOT NULL,
      "provider" character varying(64) NOT NULL,
      "code_verifier" character varying(128) NOT NULL,
      "nonce" character varying(255),
      "redirect_to" text,
      "link_user_id" text,
      "link_session_id" character varying(64),
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      CONSTRAINT "oidc_logins_pkey" PRIMARY KEY ("state")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."passkeys" (
      "id" character varying(255) NOT NULL,
      "user_id" text NOT NULL,
      "user_handle" character varying(128) NOT NULL,
      "public_key" text NOT NULL,
      "algorithm" character varying(16) NOT NULL,
      "counter" bigint NOT NULL,
      "transports" text array,
      "created_at" timestamptz NOT NULL,
      "last_used_at" timestamptz,
      CONSTRAINT "passkeys_pkey" PRIMARY KEY ("id")
    )
  `);
  await dataSource.query(`
    CREATE TABLE "${SCHEMA}"."passkey_challenges" (
      "id" character varying(64) NOT NULL,
      "type" character varying(16) NOT NULL,
      "user_id" text,
      "user_handle" character varying(128),
      "created_at" timestamptz NOT NULL,
      "expires_at" timestamptz NOT NULL,
      CONSTRAINT "passkey_challenges_pkey" PRIMARY KEY ("id")
    )
  `);
};

describe.skipIf(!isTypeormEnabled())(
  'TypeOrmAuthenticationStore contract (e2e)',
  () => {
    let dataSource: DataSource;

    /** Stores on empty tables: the `maxPending` cases need a clean slate. */
    const create = async () => {
      await dataSource.query(
        `TRUNCATE TABLE
           "${SCHEMA}"."sessions",
           "${SCHEMA}"."refresh_tokens",
           "${SCHEMA}"."refresh_token_families",
           "${SCHEMA}"."email_tokens",
           "${SCHEMA}"."magic_links",
           "${SCHEMA}"."magic_link_codes",
           "${SCHEMA}"."handoffs",
           "${SCHEMA}"."oidc_logins",
           "${SCHEMA}"."passkeys",
           "${SCHEMA}"."passkey_challenges"`,
      );

      const storage = {
        registerSource: () => undefined,
      } as unknown as AuthenticationStorage;
      const store = new TypeOrmAuthenticationStore(
        dataSource,
        storage,
        MAX_PENDING,
      );

      return {
        sessions: store,
        refreshTokens: store,
        emailTokens: store,
        magicLinks: store,
        magicLinkCodes: store,
        handoffs: store,
        oidcStates: store,
        passkeys: store,
      };
    };

    const cases = authenticationStoreContract(create, {
      contracts: [
        'sessions',
        'refreshTokens',
        'emailTokens',
        'magicLinks',
        'magicLinkCodes',
        'handoffs',
        'oidcStates',
        'passkeys',
      ],
      concurrent: true,
      maxPending: MAX_PENDING,
    });

    beforeAll(async () => {
      dataSource = new DataSource(contractOptions());
      await dataSource.initialize();
      await createTables(dataSource);
    });

    afterAll(async () => {
      await dataSource.destroy();
    });

    for (const contractCase of cases) {
      it(contractCase.name, () => contractCase.run());
    }
  },
);
