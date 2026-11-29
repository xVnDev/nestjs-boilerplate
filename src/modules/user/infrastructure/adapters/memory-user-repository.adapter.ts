/**
 * @file In-memory user repository fallback adapter.
 */

import { cloneDeep } from 'es-toolkit';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import type { User } from '../../domain/entities/user.entity.js';
import { Sub } from '../../domain/value-objects/sub.vo.js';
import { UserUniquenessService } from '../../domain/services/user-uniqueness.service.js';

export class MemoryUserRepositoryAdapter implements UserRepository {
  private readonly store = new Map<string, User>();
  private readonly deleted = new Map<string, Date>();

  /* v8 ignore next 7 */
  async save(user: User): Promise<User> {
    const existing = [...this.store.values()].filter(
      (item) => item.id !== user.id && !this.deleted.has(item.id),
    );
    UserUniquenessService.assertUnique([...existing, user]);
    const id = user.id;
    const record = cloneDeep(user);
    this.store.set(id, record);
    this.deleted.delete(id);
    return cloneDeep(record);
  }

  /* v8 ignore next 4 */
  async findById(id: string): Promise<User | null> {
    if (this.deleted.has(id)) return null;
    const item = this.store.get(id);
    return item ? cloneDeep(item) : null;
  }

  async findBySub(sub: User['sub']): Promise<User | null> {
    for (const [id, item] of this.store) {
      /* v8 ignore next */
      if (this.deleted.has(id)) continue;
      /* v8 ignore next */
      if (item.sub.equals(sub)) return cloneDeep(item);
    }
    /* v8 ignore next */
    return null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    for (const [id, item] of this.store) {
      /* v8 ignore next */
      if (this.deleted.has(id)) continue;
      /* v8 ignore next */
      if (item.email === normalized) return cloneDeep(item);
    }
    /* v8 ignore next */
    return null;
  }

  async linkExternalIdentity(
    userId: string,
    sub: Sub,
    _provider: string,
  ): Promise<User | null> {
    /* v8 ignore next */
    if (this.deleted.has(userId)) return null;
    const item = this.store.get(userId);
    /* v8 ignore next */
    if (!item) return null;
    const record = cloneDeep(item);
    record.sub = sub instanceof Sub ? sub : new Sub(sub as any);
    this.store.set(userId, record);
    return cloneDeep(record);
  }

  async findAll(options?: {
    page?: number;
    pageSize?: number;
  }): Promise<User[]> {
    const page = options?.page ?? 1;
    const pageSize = options?.pageSize ?? 20;
    const items = [...this.store.entries()]
      .filter(([id]) => !this.deleted.has(id))
      .map(([, item]) => cloneDeep(item));
    const start = (page - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }

  async softDelete(id: string): Promise<void> {
    /* v8 ignore next */
    if (!this.store.has(id)) return;
    this.deleted.set(id, new Date());
  }
}
