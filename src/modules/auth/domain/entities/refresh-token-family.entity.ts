/**
 * @file Refresh-token family aggregate.
 *
 * A family groups every refresh token descended from a single login. Only
 * salted hashes are ever stored; raw token strings never reach this entity.
 */

import { randomUUID } from 'node:crypto';
import {
  ConflictDomainError,
  ValidationDomainError,
} from '../../../shared/domain/domain-error.js';
import { Entity } from '../../../shared/domain/entity.base.js';
import { TokenHash } from '../value-objects/token-hash.vo.js';

export type RefreshTokenFamilyStatus = 'active' | 'revoked';

type TokenHashInput = TokenHash | string;

function toTokenHash(value: TokenHashInput): TokenHash {
  return value instanceof TokenHash ? value : new TokenHash(value);
}

type RefreshTokenFamilyProps = {
  id?: string;
  familyId?: string;
  userId?: string;
  accountId?: string;
  deviceId?: string | null;
  sessionId?: string | null;
  currentGeneration?: number;
  status?: RefreshTokenFamilyStatus;
  tokenHashes?: ReadonlyArray<TokenHashInput>;
  tokenHash?: TokenHashInput;
  hash?: TokenHashInput;
  currentHash?: TokenHashInput;
  hashes?: ReadonlyArray<TokenHashInput>;
};

function normaliseHashes(props: RefreshTokenFamilyProps): TokenHash[] {
  const collected: TokenHashInput[] = [];
  if (props.tokenHashes) collected.push(...props.tokenHashes);
  if (props.hashes) collected.push(...props.hashes);
  if (props.tokenHash !== undefined) collected.push(props.tokenHash);
  if (props.hash !== undefined) collected.push(props.hash);
  if (props.currentHash !== undefined) collected.push(props.currentHash);
  return collected.map(toTokenHash);
}

export class RefreshTokenFamily extends Entity<string> {
  public userId: string;
  public accountId: string | undefined;
  public deviceId: string | null;
  public sessionId: string | null;
  public status: RefreshTokenFamilyStatus;
  private readonly _hashes: TokenHash[];
  private _currentGeneration: number;

  public constructor(...args: unknown[]) {
    let props: RefreshTokenFamilyProps;
    if (args.length === 1 && args[0] && typeof args[0] === 'object') {
      props = args[0] as RefreshTokenFamilyProps;
    } else {
      props = {
        id: args[0] as string | undefined,
        userId: args[1] as string | undefined,
        hash: args[2] as TokenHashInput | undefined,
        accountId: args[3] as string | undefined,
        deviceId: args[4] as string | null | undefined,
        sessionId: args[5] as string | null | undefined,
        currentGeneration: args[6] as number | undefined,
        status: args[7] as RefreshTokenFamilyStatus | undefined,
      };
    }

    const id = (props.id ?? props.familyId ?? '').trim() || randomUUID();
    const userId = (props.userId ?? '').trim();
    if (userId.length === 0) {
      throw new ValidationDomainError('RefreshTokenFamily userId is required');
    }

    const hashes = normaliseHashes(props);
    let currentGeneration =
      props.currentGeneration ?? (hashes.length > 0 ? hashes.length - 1 : -1);

    if (currentGeneration < -1) currentGeneration = -1;
    if (hashes.length > 0 && currentGeneration > hashes.length - 1) {
      currentGeneration = hashes.length - 1;
    }

    super(id);

    this.userId = userId;
    this.accountId = props.accountId?.trim() || undefined;
    this.deviceId = props.deviceId ?? null;
    this.sessionId = props.sessionId ?? null;
    this.status = props.status ?? 'active';
    this._hashes = hashes;
    this._currentGeneration = currentGeneration;
  }

  /** Current generation index (0-based). */
  public get currentGeneration(): number {
    return this._currentGeneration;
  }

  /** All stored hashes, oldest first. */
  public get hashes(): TokenHash[] {
    return [...this._hashes];
  }

  /** The hash for the current generation, if any. */
  public get currentHash(): TokenHash | undefined {
    if (
      this._currentGeneration < 0 ||
      this._currentGeneration >= this._hashes.length
    ) {
      return undefined;
    }
    return this._hashes[this._currentGeneration];
  }

  /** Whether the family is active. */
  public isActive(): boolean {
    return this.status === 'active';
  }

  /** Whether the family is revoked. */
  public isRevoked(): boolean {
    return this.status === 'revoked';
  }

  /** Advances the family to a new refresh-token hash. */
  public rotate(newHash: TokenHashInput): void {
    if (this.status === 'revoked') {
      throw new ConflictDomainError(
        'Cannot rotate a revoked refresh-token family',
      );
    }
    const hash = toTokenHash(newHash);
    this._hashes.push(hash);
    this._currentGeneration = this._hashes.length - 1;
  }

  /**
   * Reuse detection: a presented hash matching any previous generation revokes
   * the whole family. Returns `true` when reuse is detected.
   */
  public detectReuse(presentedHash: TokenHashInput): boolean {
    if (this.status === 'revoked') {
      return true;
    }
    const target = toTokenHash(presentedHash).value;
    const index = this._hashes.findIndex((hash) => hash.value === target);
    if (index < 0) {
      return false;
    }
    if (index === this._currentGeneration) {
      return false;
    }
    this.revokeFamily();
    return true;
  }

  /** Marks the whole family as revoked. */
  public revokeFamily(): void {
    this.status = 'revoked';
  }

  /** Whether a hash is stored in any generation. */
  public hasHash(value: TokenHashInput): boolean {
    const target = toTokenHash(value).value;
    return this._hashes.some((hash) => hash.value === target);
  }
}
