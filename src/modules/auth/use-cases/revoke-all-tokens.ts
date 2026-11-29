/**
 * @file Shared token-revocation helper used by auth use cases.
 */

import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';

export async function revokeAllTokens(
  userId: string,
  familyRepos: RefreshTokenFamilyRepository[],
  blacklists: TokenBlacklist[],
  revokeUseCases: Array<{ execute: (...args: any[]) => any }>,
  revocationObjects: unknown[],
): Promise<void> {
  for (const repo of familyRepos) {
    let revoked: any = [];
    if (typeof repo.revokeByUser === 'function') {
      revoked = await repo.revokeByUser(userId);
    } else if (typeof repo.revokeByAccount === 'function') {
      revoked = await repo.revokeByAccount(userId);
    }
    const list = Array.isArray(revoked) ? revoked : revoked ? [revoked] : [];
    for (const family of list) {
      const jti =
        (typeof family?.accessTokenJti === 'string' &&
          family.accessTokenJti) ||
        (typeof family?.jti === 'string' && family.jti) ||
        (typeof family?.id === 'string' && family.id) ||
        null;
      if (jti) {
        for (const bl of blacklists) {
          await bl.add(jti, new Date(Date.now() + 24 * 60 * 60 * 1000));
        }
      }
    }
  }
  for (const uc of revokeUseCases) {
    if (typeof uc.execute === 'function') {
      await uc.execute({ type: 'user', userId, scope: 'user' });
    }
  }
  for (const obj of revocationObjects) {
    const o = obj as any;
    if (typeof o.revokeAll === 'function') await o.revokeAll(userId);
    else if (typeof o.revokeAllTokens === 'function')
      await o.revokeAllTokens(userId);
    else if (typeof o.invalidateAll === 'function')
      await o.invalidateAll(userId);
  }
  const hasRevocation =
    familyRepos.length > 0 ||
    revokeUseCases.length > 0 ||
    revocationObjects.length > 0;
  if (!hasRevocation) {
    for (const bl of blacklists) {
      await bl.add(userId, new Date(Date.now() + 24 * 60 * 60 * 1000));
    }
  }
}