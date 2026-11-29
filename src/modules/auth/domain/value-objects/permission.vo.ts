/**
 * @file Permission value object.
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { ValueObject } from '../../../shared/domain/value-object.base.js';

type PermissionProps = { value: string };

export class Permission extends ValueObject<PermissionProps> {
  public constructor(
    value: string | { value?: string; name?: string; permission?: string },
  ) {
    let raw: unknown;
    if (value && typeof value === 'object' && !(value instanceof Permission)) {
      const obj = value as Record<string, unknown>;
      raw = obj.value ?? obj.name ?? obj.permission;
    } else if (value instanceof Permission) {
      raw = value.value;
    } else {
      raw = value;
    }
    const normalised = (raw ?? '').toString().trim();
    if (normalised.length === 0) {
      throw new ValidationDomainError('Permission must not be empty');
    }
    super({ value: normalised });
    Object.freeze(this);
  }

  public get value(): string {
    return this.getProps().value;
  }

  public toString(): string {
    return this.value;
  }

  public override equals(other: unknown): boolean {
    return super.equals(other);
  }

  public static from(value: string): Permission {
    return new Permission(value);
  }

  public static of(value: string): Permission {
    return new Permission(value);
  }
}

export type PermissionValueObject = Permission;
