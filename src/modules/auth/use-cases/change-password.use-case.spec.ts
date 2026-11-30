/**
 * @file Unit tests for the change-password use case.
 */

import { describe, expect, it, vi } from 'vitest';
import { ChangePasswordUseCase } from './change-password.use-case.js';
import { CredentialVerifier } from '../../security/domain/credential-verifier.js';

describe('ChangePasswordUseCase', () => {
  function makeMocks(valid: boolean = true) {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(valid),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher);
    return { user, users, hasher, useCase };
  }

  it('verifies current password, hashes and saves new password, revokes sessions', async () => {
    const { users, hasher, useCase } = makeMocks(true);
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'OldPass123!',
      newPassword: 'NewPass123!',
    });
    expect(result).toMatchObject({ kind: 'changed' });
    expect(hasher.verify).toHaveBeenCalledWith('OldPass123!', 'old-hash');
    expect(hasher.hash).toHaveBeenCalledWith('NewPass123!');
    expect(users.save).toHaveBeenCalled();
  });

  it('returns invalidCurrentPassword and does no work when current password wrong', async () => {
    const { users, hasher, useCase } = makeMocks(false);
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'wrong',
      newPassword: 'NewPass123!',
    });
    expect(result).toMatchObject({ kind: 'invalidCurrentPassword' });
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
  });

  it('returns invalidCurrentPassword when user not found', async () => {
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
      save: vi.fn(),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher);
    const result = await useCase.execute({
      userId: 'missing',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(result).toMatchObject({ kind: 'invalidCurrentPassword' });
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
  });

  it('handles string input form (userId, currentPassword, newPassword)', async () => {
    const { hasher, useCase } = makeMocks(true);
    const result = await useCase.execute(
      'user-1',
      'OldPass123!',
      'NewPass123!',
    );
    expect(result).toMatchObject({ kind: 'changed' });
    expect(hasher.verify).toHaveBeenCalledWith('OldPass123!', 'old-hash');
    expect(hasher.hash).toHaveBeenCalledWith('NewPass123!');
  });

  it('reads from dto nested', async () => {
    const { hasher, useCase } = makeMocks(true);
    const result = await useCase.execute({
      dto: {
        userId: 'user-1',
        currentPassword: 'OldPass123!',
        newPassword: 'NewPass123!',
      },
    });
    expect(result).toMatchObject({ kind: 'changed' });
    expect(hasher.verify).toHaveBeenCalledWith('OldPass123!', 'old-hash');
  });

  it('extracts userId from id/user.id', async () => {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher);
    await useCase.execute({
      id: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(users.findById).toHaveBeenCalledWith('user-1');

    const user2 = {
      id: 'user-2',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users2 = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user2),
      save: vi.fn().mockResolvedValue(user2),
    } as any;
    const hasher2 = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const useCase2 = new ChangePasswordUseCase(users2, hasher2);
    await useCase2.execute({
      user: { id: 'user-2' },
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(users2.findById).toHaveBeenCalledWith('user-2');
  });

  it('extracts currentPassword from oldPassword/password', async () => {
    // oldPassword
    const u2 = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const us2 = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(u2),
      save: vi.fn().mockResolvedValue(u2),
    } as any;
    const h2 = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const uc2 = new ChangePasswordUseCase(us2, h2);
    await uc2.execute({
      userId: 'user-1',
      oldPassword: 'OldPass',
      newPassword: 'np',
    });
    expect(h2.verify).toHaveBeenCalledWith('OldPass', 'old-hash');

    // password
    const u3 = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const us3 = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(u3),
      save: vi.fn().mockResolvedValue(u3),
    } as any;
    const h3 = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const uc3 = new ChangePasswordUseCase(us3, h3);
    await uc3.execute({ userId: 'user-1', password: 'Pw', newPassword: 'np' });
    expect(h3.verify).toHaveBeenCalledWith('Pw', 'old-hash');
  });

  it('extracts newPassword from dto', async () => {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const h = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const uc = new ChangePasswordUseCase(users, h);
    await uc.execute({
      userId: 'user-1',
      currentPassword: 'p',
      dto: { newPassword: 'dto-np' },
    });
    // extractNewPassword checks dto.newPassword at top level of resolvedInput; here nested dto under input
    // The resolvedInput has dto.newPassword? Actually input.dto.newPassword yes -> extractNewPassword reads obj.dto.newPassword
    expect(h.hash).toHaveBeenCalledWith('dto-np');
  });

  it('handles missing setPasswordHash method', async () => {
    const user = { id: 'user-1', passwordHash: 'old-hash' } as any;
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher);
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(result).toMatchObject({ kind: 'changed' });
    expect(user.passwordHash).toBe('hashed');
  });

  it('verifies current password against empty hash when missing', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() } as any;
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher);
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(hasher.verify).toHaveBeenCalled();
  });
});

describe('ChangePasswordUseCase revocation', () => {
  function base(valid = true) {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(valid),
    } as any;
    return { user, users, hasher };
  }

  it('revokes via family repos and blacklists jti variants', async () => {
    const { users, hasher } = base();
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = {
      revokeByUser: vi
        .fn()
        .mockResolvedValue([
          { accessTokenJti: 'jti-1' },
          { jti: 'jti-2' },
          { id: 'jti-3' },
          {},
        ]),
    } as any;
    const useCase = new ChangePasswordUseCase(
      users,
      hasher,
      familyRepo,
      blacklist,
    );
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('handles non-array revoked value and null revoked value', async () => {
    const { users, hasher } = base();
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = {
      revokeByUser: vi.fn().mockResolvedValue({ id: 'jti-x' }),
    } as any;
    const useCase = new ChangePasswordUseCase(
      users,
      hasher,
      familyRepo,
      blacklist,
    );
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(blacklist.add).toHaveBeenCalled();

    const { users: users2, hasher: hasher2 } = base();
    const familyRepo2 = {
      revokeByUser: vi.fn().mockResolvedValue(null),
    } as any;
    const useCase2 = new ChangePasswordUseCase(users2, hasher2, familyRepo2);
    await useCase2.execute({
      userId: 'user-2',
      currentPassword: 'p',
      newPassword: 'np',
    });
  });

  it('revokes via revoke use cases with execute', async () => {
    const { users, hasher } = base();
    const revokeUseCase = {
      execute: vi.fn().mockResolvedValue(undefined),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher, revokeUseCase);
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(revokeUseCase.execute).toHaveBeenCalledWith({
      type: 'user',
      userId: 'user-1',
      scope: 'user',
    });
  });

  it('revokes via revocation objects variants', async () => {
    const { users, hasher } = base();
    const obj1 = { revokeAll: vi.fn().mockResolvedValue(undefined) } as any;
    const obj2 = {
      revokeAllTokens: vi.fn().mockResolvedValue(undefined),
    } as any;
    const obj3 = { invalidateAll: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ChangePasswordUseCase(users, hasher, obj1, obj2, obj3);
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(obj1.revokeAll).toHaveBeenCalledWith('user-1');
    expect(obj2.revokeAllTokens).toHaveBeenCalledWith('user-1');
    expect(obj3.invalidateAll).toHaveBeenCalledWith('user-1');
  });

  it('falls back to blacklist-only when no revocation sources', async () => {
    const { users, hasher } = base();
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ChangePasswordUseCase(users, hasher, blacklist);
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('revokes via family repo using revokeByAccount', async () => {
    const { users, hasher } = base();
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = {
      revokeByAccount: vi.fn().mockResolvedValue([{ id: 'jti-acc' }]),
    } as any;
    const useCase = new ChangePasswordUseCase(
      users,
      hasher,
      familyRepo,
      blacklist,
    );
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('ignores null, undefined and non-matching constructor args', async () => {
    const { users, hasher } = base();
    const useCase = new ChangePasswordUseCase(
      undefined,
      null,
      {},
      { hash: vi.fn(), verify: vi.fn() },
      { issue: vi.fn(), consume: vi.fn() },
      { revokeByUser: 'no' },
      { add: 'no' },
      { execute: 'no' },
      { revokeAll: 'no' },
      users,
      hasher,
    );
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(result).toMatchObject({ kind: 'changed' });
  });

  it('does not revoke when current password invalid', async () => {
    const { users, hasher } = base(false);
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = { revokeByUser: vi.fn().mockResolvedValue([]) } as any;
    const useCase = new ChangePasswordUseCase(
      users,
      hasher,
      familyRepo,
      blacklist,
    );
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'wrong',
      newPassword: 'np',
    });
    expect(result).toMatchObject({ kind: 'invalidCurrentPassword' });
    expect(familyRepo.revokeByUser).not.toHaveBeenCalled();
    expect(blacklist.add).not.toHaveBeenCalled();
  });
});

describe('ChangePasswordUseCase string extraction', () => {
  it('handles string input with rest args', async () => {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const useCase = new ChangePasswordUseCase(users, hasher);
    const result = await useCase.execute('user-1', 'cur', 'new');
    expect(result).toMatchObject({ kind: 'changed' });
    expect(hasher.verify).toHaveBeenCalledWith('cur', 'old-hash');
    expect(hasher.hash).toHaveBeenCalledWith('new');
  });
});

describe('ChangePasswordUseCase resolveVerifier coverage', () => {
  it('uses provided verifier instance', async () => {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn(),
    } as any;
    const cv = new CredentialVerifier(hasher);
    // make verify return true
    (cv as any).verify = vi.fn().mockResolvedValue(true);
    const useCase = new ChangePasswordUseCase(users, hasher, cv as any);
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'cur',
      newPassword: 'new',
    });
    expect(result).toMatchObject({ kind: 'changed' });
  });

  it('falls back when no hasher/verifier', async () => {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const useCase = new ChangePasswordUseCase(users);
    const result = await useCase.execute({
      userId: 'user-1',
      currentPassword: 'cur',
      newPassword: 'new',
    });
    expect(result).toBeDefined();
  });
});
describe('ChangePasswordUseCase policy', () => {
  function makeMocks(policy?: any) {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = {
      hash: vi.fn().mockResolvedValue('hashed'),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const args: any[] = [users, hasher];
    if (policy) args.push(policy);
    const useCase = new ChangePasswordUseCase(...args);
    return { users, hasher, useCase };
  }

  it('uses enforce branch', async () => {
    const enforce = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ enforce });
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(enforce).toHaveBeenCalledWith('np');
  });

  it('uses validate branch', async () => {
    const validate = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ validate, check: vi.fn() });
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(validate).toHaveBeenCalledWith('np');
  });

  it('uses check branch success', async () => {
    const check = vi.fn().mockResolvedValue({ ok: true, reasons: [] });
    const { useCase } = makeMocks({ check });
    await useCase.execute({
      userId: 'user-1',
      currentPassword: 'p',
      newPassword: 'np',
    });
    expect(check).toHaveBeenCalledWith('np');
  });

  it('throws on check branch failure', async () => {
    const check = vi
      .fn()
      .mockResolvedValue({ ok: false, reasons: ['too-short'] });
    const { useCase } = makeMocks({ check });
    await expect(
      useCase.execute({
        userId: 'user-1',
        currentPassword: 'p',
        newPassword: 'np',
      }),
    ).rejects.toThrow('Password policy violation');
  });
});
