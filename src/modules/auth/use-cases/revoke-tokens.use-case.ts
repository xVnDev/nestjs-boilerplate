/**
 * @file Revoke tokens use case (multi-scope).
 */

import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  REFRESH_TOKEN_FAMILY_REPOSITORY,
  TOKEN_BLACKLIST,
  TOKEN_ISSUER,
} from '../../shared/ports/tokens.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { TokenIssuer } from '../../shared/ports/token-issuer.port.js';
import { RevocationCommand } from '../domain/value-objects/revocation-command.vo.js';
import { AuditEmitter } from '../../security/application/audit.emitter.js';

type TokenClaims = {
  jti?: string;
  sub?: string;
  exp?: number;
  iat?: number;
};

function toExpiresAt(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === 'number') {
    return new Date(value > 1e12 ? value : value * 1000);
  }
  if (typeof value === 'string') {
    const asNumber = Number(value);
    if (Number.isFinite(asNumber)) {
      return new Date(asNumber > 1e12 ? asNumber : asNumber * 1000);
    }
  }
  return null;
}

function familyExpiry(family: any): Date | null {
  return (
    toExpiresAt(family?.expiresAt) ??
    toExpiresAt(family?.accessTokenExpiresAt) ??
    toExpiresAt(family?.tokenExpiresAt) ??
    toExpiresAt(family?.exp) ??
    toExpiresAt(family?.accessTokenExp)
  );
}

function familyJti(family: any): string | null {
  return (
    (typeof family?.accessTokenJti === 'string' && family.accessTokenJti) ||
    (typeof family?.jti === 'string' && family.jti) ||
    (typeof family?.accessJti === 'string' && family.accessJti) ||
    (typeof family?.tokenId === 'string' && family.tokenId) ||
    null
  );
}

@Injectable()
export class RevokeTokensUseCase {
  public constructor(
    @Inject(REFRESH_TOKEN_FAMILY_REPOSITORY)
    private readonly families: RefreshTokenFamilyRepository,
    @Inject(TOKEN_BLACKLIST) private readonly blacklist: TokenBlacklist,
    @Optional()
    @Inject(TOKEN_ISSUER)
    private readonly tokenIssuer?: TokenIssuer,
    @Optional()
    @Inject(AuditEmitter)
    private readonly audit?: AuditEmitter,
  ) {}

  public async execute(
    input: RevocationCommand | Record<string, unknown> | string,
    accessToken?: string,
  ): Promise<any[]> {
    const command =
      input instanceof RevocationCommand
        ? input
        : new RevocationCommand(input as any);

    let revokePromise: Promise<any[]>;
    switch (command.type) {
      case 'account':
        revokePromise = this.families.revokeByAccount(command.accountId!);
        break;
      case 'user':
        revokePromise = this.families.revokeByUser(command.userId!);
        break;
      case 'device':
        revokePromise = this.families.revokeByDevice(command.deviceId!);
        break;
      case 'session':
      default:
        revokePromise = this.families.revokeBySession(command.sessionId!);
        break;
    }

    const revoked = await revokePromise;

    // Optionally verify a presented access token to derive jti/expiry.
    let verified: TokenClaims | null = null;
    if (this.tokenIssuer) {
      try {
        verified = (await this.tokenIssuer.verify(
          accessToken ?? '',
        )) as TokenClaims;
      } catch {
        verified = null;
      }
    }

    const revokedFamilies = Array.isArray(revoked) ? revoked : [];

    for (const family of revokedFamilies) {
      if (typeof family?.revokeFamily === 'function') {
        family.revokeFamily();
      }

      let jti = familyJti(family);
      if (!jti && verified?.jti) jti = verified.jti;
      if (!jti && typeof family?.id === 'string') jti = family.id;
      if (!jti) jti = command.sessionId ?? command.userId ?? 'token';

      let expiresAt = familyExpiry(family);
      if (!expiresAt && verified?.exp) {
        expiresAt = new Date(
          verified.exp > 1e12 ? verified.exp : verified.exp * 1000,
        );
      }
      if (!expiresAt) {
        expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      }

      await this.blacklist.add(jti, expiresAt);
    }

    // If nothing was revoked but an access token was provided, blacklist it.
    if (revokedFamilies.length === 0 && accessToken) {
      const jti = verified?.jti ?? accessToken;
      const expiresAt = verified?.exp
        ? new Date(verified.exp > 1e12 ? verified.exp : verified.exp * 1000)
        : new Date(Date.now() + 15 * 60 * 1000);
      await this.blacklist.add(jti, expiresAt);
    }

    await this.audit?.emit({
      actorId: String(
        command.userId ??
          command.accountId ??
          command.sessionId ??
          command.deviceId ??
          'unknown',
      ),
      action: 'auth.tokens.revoke',
      target: command.type,
      outcome: 'success',
      metadata: {
        scope: command.type,
        revoked: revokedFamilies.length,
      },
    });

    return revokedFamilies;
  }
}
