/**
 * @file Real-Postgres integration for field encryption at rest and queryability.
 */

import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { faker } from '@faker-js/faker';
import {
  canStartPostgres,
  startPostgres,
} from './support/postgres-container.js';
import { Init1795719746297 } from '../src/migrations/1795719746297-Init.js';
import { AddUsersTable1795719746298 } from '../src/modules/user/infrastructure/persistence/migrations/1795719746298-AddUsersTable.js';
import { AddUserEmailVerified1795719746299 } from '../src/modules/user/infrastructure/persistence/migrations/1795719746299-AddUserEmailVerified.js';
import { FieldEncryption1795719746302 } from '../src/migrations/1795719746302-FieldEncryption.js';
import { LockoutState1795719746302 } from '../src/migrations/1795719746302-LockoutState.js';
import { UserOrmEntity } from '../src/modules/user/infrastructure/persistence/user.orm-entity.js';
import { SoftDeleteEntity } from '../src/modules/shared/infrastructure/persistence/soft-delete.entity.js';
import { AesGcmEncryptionService } from '../src/common/crypto/aes-gcm-encryption.service.js';
import {
  clearEncryptedColumnService,
  registerEncryptedColumnService,
} from '../src/common/crypto/encrypted-column.transformer.js';
import {
  clearBlindIndexKey,
  registerBlindIndexKey,
} from '../src/common/crypto/blind-index.js';
import { blindIndex } from '../src/common/crypto/blind-index.js';

const KEY_V1 = Buffer.alloc(32, 1).toString('base64');
const KEY_V2 = Buffer.alloc(32, 2).toString('base64');
const BLIND_KEY = Buffer.alloc(32, 9).toString('base64');

describe.skipIf(!canStartPostgres())('field encryption (integration)', () => {
  let container: Awaited<ReturnType<typeof startPostgres>>['container'];
  let dataSource: DataSource;
  let encryption: AesGcmEncryptionService;

  beforeAll(async () => {
    process.env.ENCRYPTION_ACTIVE_KID = 'v1';
    process.env.ENCRYPTION_KEYS = JSON.stringify([
      { kid: 'v1', key: KEY_V1 },
      { kid: 'v2', key: KEY_V2 },
    ]);
    process.env.ENCRYPTION_BLIND_INDEX_KEY = BLIND_KEY;

    encryption = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1, v2: KEY_V2 },
      blindIndexKey: BLIND_KEY,
    });
    registerEncryptedColumnService(encryption);
    registerBlindIndexKey(BLIND_KEY);

    const pg = await startPostgres();
    container = pg.container;
    dataSource = new DataSource({
      type: 'postgres',
      url: pg.url,
      synchronize: false,
      entities: [SoftDeleteEntity, UserOrmEntity],
      migrations: [
        Init1795719746297,
        AddUsersTable1795719746298,
        AddUserEmailVerified1795719746299,
        FieldEncryption1795719746302,
        LockoutState1795719746302,
      ],
    });
    await dataSource.initialize();
    await dataSource.runMigrations();
  }, 120000);

  afterAll(async () => {
    clearEncryptedColumnService();
    clearBlindIndexKey();
    if (dataSource?.isInitialized) await dataSource.destroy();
    if (container) await container.stop();
  });

  it('stores ciphertext at rest but decrypts transparently through repository', async () => {
    const repo = dataSource.getRepository(UserOrmEntity);
    const email = faker.internet.email().toLowerCase();
    const id = faker.string.uuid();
    const sub = `local:${faker.string.uuid()}`;

    await repo.save(
      repo.create({
        id,
        sub,
        email,
        emailBlindIndex: blindIndex(email, { context: 'user.email' }),
        passwordHash: null,
        isActive: true,
        emailVerified: true,
      }),
    );

    const loaded = await repo.findOne({ where: { id } });
    expect(loaded?.email).toBe(email);

    const raw: Array<{ email: string }> = await dataSource.query(
      'SELECT "email" FROM "users" WHERE "id" = $1',
      [id],
    );
    expect(raw[0]?.email).not.toContain(email);
    expect(raw[0]?.email).toContain('"kid"');
    expect(raw[0]?.email).toContain('"ciphertext"');
  });

  it('supports equality lookup via blind index', async () => {
    const repo = dataSource.getRepository(UserOrmEntity);
    const email = faker.internet.email().toLowerCase();
    const id = faker.string.uuid();

    await repo.save(
      repo.create({
        id,
        sub: `local:${faker.string.uuid()}`,
        email,
        emailBlindIndex: blindIndex(email, { context: 'user.email' }),
        passwordHash: null,
        isActive: true,
        emailVerified: true,
      }),
    );

    const found = await repo.findOne({
      where: {
        emailBlindIndex: blindIndex(email, { context: 'user.email' }),
      },
    });
    expect(found?.id).toBe(id);
    expect(found?.email).toBe(email);
  });

  it('decrypts v1-encrypted rows after rotating active kid to v2', async () => {
    const repo = dataSource.getRepository(UserOrmEntity);
    const email = faker.internet.email().toLowerCase();
    const id = faker.string.uuid();

    await repo.save(
      repo.create({
        id,
        sub: `local:${faker.string.uuid()}`,
        email,
        emailBlindIndex: blindIndex(email, { context: 'user.email' }),
        passwordHash: null,
        isActive: true,
        emailVerified: true,
      }),
    );

    const rawBefore: Array<{ email: string }> = await dataSource.query(
      'SELECT "email" FROM "users" WHERE "id" = $1',
      [id],
    );
    expect(rawBefore[0]?.email).toContain('"kid":"v1"');

    encryption.rotateActiveKid('v2');

    const loaded = await repo.findOne({ where: { id } });
    expect(loaded?.email).toBe(email);

    const email2 = faker.internet.email().toLowerCase();
    const id2 = faker.string.uuid();
    await repo.save(
      repo.create({
        id: id2,
        sub: `local:${faker.string.uuid()}`,
        email: email2,
        emailBlindIndex: blindIndex(email2, { context: 'user.email' }),
        passwordHash: null,
        isActive: true,
        emailVerified: true,
      }),
    );
    const rawAfter: Array<{ email: string }> = await dataSource.query(
      'SELECT "email" FROM "users" WHERE "id" = $1',
      [id2],
    );
    expect(rawAfter[0]?.email).toContain('"kid":"v2"');
    expect(rawBefore[0]?.email).toContain('"kid":"v1"');
  });
});
