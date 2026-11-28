/**
 * @file Refresh-token family repository port.
 */

import type {
  RefreshTokenFamily,
} from '../../auth/domain/entities/refresh-token-family.entity.js';
import type { TokenHash } from '../../auth/domain/value-objects/token-hash.vo.js';

/**
 * Narrow repository contract for {@link RefreshTokenFamily} aggregates.
 */
export interface RefreshTokenFamilyRepository {
  save(family: RefreshTokenFamily): Promise<RefreshTokenFamily>;
  findByHash(hash: string | TokenHash): Promise<RefreshTokenFamily | null>;
  findById(id: string): Promise<RefreshTokenFamily | null>;
  revokeByUser(userId: string): Promise<RefreshTokenFamily[]>;
  revokeByAccount(accountId: string): Promise<RefreshTokenFamily[]>;
  revokeByDevice(deviceId: string): Promise<RefreshTokenFamily[]>;
  revokeBySession(sessionId: string): Promise<RefreshTokenFamily[]>;
}

export type RefreshTokenFamilyRepositoryPort = RefreshTokenFamilyRepository;
