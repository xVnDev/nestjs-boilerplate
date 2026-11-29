import { describe, expect, it, vi } from 'vitest';
import { ConflictDomainError } from '../../shared/domain/domain-error.js';
import { StandardProfile } from '../domain/oauth2/standard-profile.js';
import { LinkOrCreateUserUseCase } from './link-or-create-user.use-case.js';

function makeRepo() {
  return {
    findBySub: vi.fn(),
    findByEmail: vi.fn(),
    linkExternalIdentity: vi.fn(),
    save: vi.fn(async (u: any) => u),
  };
}

describe('LinkOrCreateUserUseCase', () => {
  it('returns existing user when sub matches', async () => {
    const repo = makeRepo();
    const existing = {
      id: 'u1',
      sub: { equals: () => true, toString: () => 'g:1' },
    } as any;
    repo.findBySub.mockResolvedValue(existing);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:1',
      email: 'a@b.com',
      emailVerified: true,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.execute(profile);
    expect(result).toBe(existing);
    expect(repo.linkExternalIdentity).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('links when verified email matches', async () => {
    const repo = makeRepo();
    const existing = { id: 'u2', email: 'a@b.com' } as any;
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(existing);
    repo.linkExternalIdentity.mockResolvedValue({ id: 'u2' });
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:2',
      email: 'a@b.com',
      emailVerified: true,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.execute(profile);
    expect(repo.linkExternalIdentity).toHaveBeenCalledTimes(1);
    expect(repo.save).not.toHaveBeenCalled();
    expect(result.id).toBe('u2');
  });

  it('does not merge for unverified email and rejects duplicate', async () => {
    const repo = makeRepo();
    const existing = { id: 'u3', email: 'a@b.com' } as any;
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(existing);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:3',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'google',
      displayName: 'A',
    });
    await expect(uc.execute(profile)).rejects.toBeInstanceOf(
      ConflictDomainError,
    );
    expect(repo.linkExternalIdentity).not.toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('creates new user when no match', async () => {
    const repo = makeRepo();
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(null);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:4',
      email: 'new@b.com',
      emailVerified: false,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.execute(profile);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(result.email).toBe('new@b.com');
  });

  it('creates when verified email does not match', async () => {
    const repo = makeRepo();
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(null);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:5',
      email: 'new2@b.com',
      emailVerified: true,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.execute(profile);
    expect(repo.findByEmail).toHaveBeenCalledTimes(2);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(result.email).toBe('new2@b.com');
  });

  it('returns original user when linking returns null', async () => {
    const repo = makeRepo();
    const existing = { id: 'u9', email: 'a@b.com' } as any;
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(existing);
    repo.linkExternalIdentity.mockResolvedValue(null);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:9',
      email: 'a@b.com',
      emailVerified: true,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.execute(profile);
    expect(repo.linkExternalIdentity).toHaveBeenCalledTimes(1);
    expect(result).toBe(existing);
  });

  it('skips duplicate email check when email is empty', async () => {
    const repo = makeRepo();
    repo.findBySub.mockResolvedValue(null);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:10',
      email: '',
      emailVerified: false,
      provider: 'google',
      displayName: 'A',
    });
    await expect(uc.execute(profile)).rejects.toThrow();
    expect(repo.findByEmail).not.toHaveBeenCalled();
  });

  it('run delegates to execute', async () => {
    const repo = makeRepo();
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(null);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:11',
      email: 'run@b.com',
      emailVerified: false,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.run(profile);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(result.email).toBe('run@b.com');
  });

  it('linkOrCreate delegates to execute', async () => {
    const repo = makeRepo();
    repo.findBySub.mockResolvedValue(null);
    repo.findByEmail.mockResolvedValue(null);
    const uc = new LinkOrCreateUserUseCase(repo as any);
    const profile = new StandardProfile({
      sub: 'g:12',
      email: 'link@b.com',
      emailVerified: false,
      provider: 'google',
      displayName: 'A',
    });
    const result = await uc.linkOrCreate(profile);
    expect(repo.save).toHaveBeenCalledTimes(1);
    expect(result.email).toBe('link@b.com');
  });
});
