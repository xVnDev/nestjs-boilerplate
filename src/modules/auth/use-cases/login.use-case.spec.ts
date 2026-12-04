/**
 * @file Unit tests for the login use case.
 */

import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { LoginUseCase } from './login.use-case.js';
import { CredentialVerifier } from '../../security/domain/credential-verifier.js';

describe('LoginUseCase', () => {
  function makeIssuer() {
    return {
      issueAccessToken: vi.fn().mockResolvedValue('access-token'),
      issueRefreshToken: vi.fn().mockResolvedValue('refresh-token'),
      verify: vi.fn(),
    } as any;
  }

  it('issues tokens and zero queue calls for a verified user', async () => {
    const faker = createSeededFaker(1);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
      isActive: true,
    };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      findById: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;

    const useCase = new LoginUseCase(users, hasher, issuer, queue);
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });

    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('tokens');
    expect(issuer.issueAccessToken).toHaveBeenCalledTimes(1);
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('enqueues one verification mail for an unverified user', async () => {
    const faker = createSeededFaker(2);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: false,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
      isActive: true,
    };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;

    const useCase = new LoginUseCase(users, hasher, issuer, queue);
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });

    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('unverified');
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
    const payload = queue.enqueue.mock.calls[0][1];
    expect(payload).toMatchObject({ userId: user.id });
  });

  it('returns invalidCredentials generically and no side effects', async () => {
    const users = { findByEmail: vi.fn().mockResolvedValue(null) } as any;
    const hasher = { hash: vi.fn(), verify: vi.fn() } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;

    const useCase = new LoginUseCase(users, hasher, issuer, queue);
    const result: any = await useCase.execute({
      email: 'a@b.com',
      password: 'password123',
    });

    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('invalidCredentials');
    expect(issuer.issueAccessToken).not.toHaveBeenCalled();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('returns locked when store says locked', async () => {
    const faker = createSeededFaker(3);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
    };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const hasher = { hash: vi.fn(), verify: vi.fn() } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(true),
      recordFailure: vi.fn(),
      reset: vi.fn(),
    } as any;

    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
    );
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });
    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('locked');
    expect(hasher.verify).not.toHaveBeenCalled();
  });

  it('records failure for unknown user when store present', async () => {
    const users = { findByEmail: vi.fn().mockResolvedValue(null) } as any;
    const hasher = { hash: vi.fn(), verify: vi.fn() } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(false),
      recordFailure: vi.fn().mockResolvedValue(1),
      reset: vi.fn(),
    } as any;

    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
    );
    const result: any = await useCase.execute({
      email: 'a@b.com',
      password: 'password123',
    });
    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('invalidCredentials');
    expect(store.recordFailure).toHaveBeenCalled();
  });

  it('records failure for wrong password when store present', async () => {
    const faker = createSeededFaker(4);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
    };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(false),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(false),
      recordFailure: vi.fn().mockResolvedValue(1),
      reset: vi.fn(),
    } as any;

    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
    );
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });
    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('invalidCredentials');
    expect(store.recordFailure).toHaveBeenCalled();
  });

  it('resets store on successful login', async () => {
    const faker = createSeededFaker(5);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
    };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const store = {
      isLocked: vi.fn().mockResolvedValue(false),
      recordFailure: vi.fn(),
      reset: vi.fn().mockResolvedValue(undefined),
    } as any;

    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      store,
    );
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });
    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('tokens');
    expect(store.reset).toHaveBeenCalled();
  });

  it('works with families repository', async () => {
    const faker = createSeededFaker(6);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
    };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const families = {
      save: vi.fn().mockResolvedValue(undefined),
      revokeBySession: vi.fn(),
    } as any;

    const useCase = new LoginUseCase(users, hasher, issuer, queue, families);
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });
    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('tokens');
    expect(families.save).toHaveBeenCalled();
  });
});

describe('LoginUseCase resolveVerifier coverage', () => {
  it('uses provided verifier instance', async () => {
    const faker = createSeededFaker(3);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
      isActive: true,
    };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      findById: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = {
      issueAccessToken: vi.fn().mockResolvedValue('a'),
      issueRefreshToken: vi.fn().mockResolvedValue('r'),
      verify: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const cv = new CredentialVerifier(hasher);
    const useCase = new LoginUseCase(users, cv, issuer, queue);
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });
    expect(result.kind ?? result.status).toBe('tokens');
  });

  it('falls back when no hasher/verifier', async () => {
    const users = { findByEmail: vi.fn().mockResolvedValue(null) } as any;
    const issuer = {
      issueAccessToken: vi.fn(),
      issueRefreshToken: vi.fn(),
      verify: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const useCase = new LoginUseCase(users, issuer, queue);
    const result: any = await useCase.execute({
      email: 'a@b.com',
      password: 'password123',
    });
    expect(result.kind ?? result.status).toBe('invalidCredentials');
  });
});
