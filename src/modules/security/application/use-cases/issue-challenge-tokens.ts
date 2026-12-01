/**
 * @file Shared helper for issuing auth tokens after an MFA challenge succeeds.
 */

import { randomUUID } from 'node:crypto';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import { buildIssuedTokens } from '../../../auth/use-cases/token-utils.js';

export async function issueChallengeTokens(
  users: UserRepository,
  issuer: TokenIssuer,
  userId: string,
): Promise<{
  accessToken: string;
  refreshToken: string;
  tokens: ReturnType<typeof buildIssuedTokens>;
}> {
  const user: any = await (users as any).findById?.(userId);
  const session = randomUUID();
  const tokenId = randomUUID();
  const payload = {
    sub: user?.sub?.toString?.() ?? String(userId),
    userId,
    email: user?.email,
    roles: Array.isArray(user?.roles) ? user.roles : [],
    jti: tokenId,
    sid: session,
  };
  const accessToken = await issuer.issueAccessToken(payload as any);
  const refreshToken = await issuer.issueRefreshToken(payload as any);
  const tokens = buildIssuedTokens(accessToken, refreshToken);
  return { accessToken, refreshToken, tokens };
}
