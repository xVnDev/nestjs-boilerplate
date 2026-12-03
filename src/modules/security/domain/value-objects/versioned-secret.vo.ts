/**
 * @file Immutable versioned secret value object.
 */

/** Input accepted by {@link VersionedSecret.create}. */
export interface VersionedSecretInput {
  /** Monotonic version within a purpose. */
  version: number;
  /** Plaintext value; adapters encrypt it before persistence. */
  value: string;
  /** When this version was published. */
  createdAt?: Date;
  /** Whether this is the current active version. */
  isActive?: boolean;
}

/**
 * One immutable secret version. Rotating publishes a new version and marks the
 * previous one inactive while keeping it readable during the grace window.
 */
export class VersionedSecret {
  public readonly version: number;
  public readonly value: string;
  public readonly createdAt: Date;
  public readonly isActive: boolean;

  public constructor(input: VersionedSecretInput) {
    if (!Number.isInteger(input.version) || input.version < 1) {
      throw new Error('version must be a positive integer');
    }
    if (typeof input.value !== 'string' || input.value.length === 0) {
      throw new Error('value must be a non-empty string');
    }
    const createdAt = input.createdAt ?? new Date();
    if (Number.isNaN(createdAt.getTime())) {
      throw new Error('createdAt must be a valid date');
    }
    this.version = input.version;
    this.value = input.value;
    this.createdAt = createdAt;
    this.isActive = input.isActive ?? false;
  }

  /** Creates a versioned secret from structured input. */
  public static create(input: VersionedSecretInput): VersionedSecret {
    return new VersionedSecret(input);
  }

  /** Returns a copy with the active flag set. */
  public activate(): VersionedSecret {
    return new VersionedSecret({
      version: this.version,
      value: this.value,
      createdAt: this.createdAt,
      isActive: true,
    });
  }

  /** Returns a copy with the active flag cleared. */
  public deactivate(): VersionedSecret {
    return new VersionedSecret({
      version: this.version,
      value: this.value,
      createdAt: this.createdAt,
      isActive: false,
    });
  }

  /** True when this version is newer than `other`. */
  public isNewerThan(other: VersionedSecret): boolean {
    return this.version > other.version;
  }
}
