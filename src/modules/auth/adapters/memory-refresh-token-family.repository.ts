/**
 * @file In-memory refresh-token family repository fallback adapter.
 */

import { cloneDeep } from 'es-toolkit';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import type { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import type { TokenHash } from '../domain/value-objects/token-hash.vo.js';

function hashValue(value: string | TokenHash): string {
  return typeof value === 'string' ? value.trim() : value.value;
}

export class MemoryRefreshTokenFamilyRepository implements RefreshTokenFamilyRepository {
  private readonly families = new Map<string, RefreshTokenFamily>();
  private readonly byHash = new Map<string, string>();

  private index(family: RefreshTokenFamily): void {
    this.families.set(family.id, cloneDeep(family));
    for (const hash of family.hashes) {
      this.byHash.set(hash.value, family.id);
    }
  }

  public async save(family: RefreshTokenFamily): Promise<RefreshTokenFamily> {
    const record = cloneDeep(family);
    this.index(record);
    return cloneDeep(record);
  }

  public async findByHash(
    hash: string | TokenHash,
  ): Promise<RefreshTokenFamily | null> {
    const id = this.byHash.get(hashValue(hash));
    if (!id) return null;
    const family = this.families.get(id);
    return family ? cloneDeep(family) : null;
  }

  public async findById(id: string): Promise<RefreshTokenFamily | null> {
    const family = this.families.get(id);
    return family ? cloneDeep(family) : null;
  }

  private revokeMatching(
    predicate: (family: RefreshTokenFamily) => boolean,
  ): RefreshTokenFamily[] {
    const affected: RefreshTokenFamily[] = [];
    for (const [id, family] of this.families) {
      if (!predicate(family)) continue;
      const revoked = cloneDeep(family);
      revoked.revokeFamily();
      this.families.set(id, revoked);
      affected.push(cloneDeep(revoked));
    }
    return affected;
  }

  public async revokeByUser(userId: string): Promise<RefreshTokenFamily[]> {
    return this.revokeMatching((family) => family.userId === userId);
  }

  public async revokeByAccount(
    accountId: string,
  ): Promise<RefreshTokenFamily[]> {
    return this.revokeMatching((family) => family.accountId === accountId);
  }

  public async revokeByDevice(deviceId: string): Promise<RefreshTokenFamily[]> {
    return this.revokeMatching((family) => family.deviceId === deviceId);
  }

  public async revokeBySession(
    sessionId: string,
  ): Promise<RefreshTokenFamily[]> {
    return this.revokeMatching((family) => family.sessionId === sessionId);
  }
}
