import type { KeyvStoreAdapter, StoredData } from 'keyv';
import { EventEmitter } from 'node:events';

/** How long a failing replica is skipped before it is tried again. */
const REPLICA_COOLDOWN_MS = 30_000;

type Replica = {
  store: KeyvStoreAdapter;
  unhealthyUntil: number;
};

/**
 * A Keyv store that spreads reads across Redis read replicas and sends every
 * write to a single primary instance.
 *
 * Every read starts at the next healthy replica, so a cache hit is served by
 * one replica and the read load is spread evenly. Because the replicas hold
 * copies of the primary, a miss on a replica is a miss everywhere: the read
 * goes straight to the primary instead of walking the remaining replicas.
 * Only a replica that cannot be reached is skipped in favour of the next one,
 * and it is left out of the rotation for a cooldown period.
 *
 * Writes, deletes and clears only touch the primary; the replicas follow it
 * through Redis replication.
 */
export class ReadWriteRedisStore
  extends EventEmitter
  implements KeyvStoreAdapter
{
  opts: Record<string, never> = {};

  namespace?: string;

  private nextReader = 0;

  private readonly replicas: Replica[];

  constructor(
    private readonly primary: KeyvStoreAdapter,
    readers: KeyvStoreAdapter[] = [],
  ) {
    super();

    this.replicas = readers.map((store) => ({ store, unhealthyUntil: 0 }));

    // Keyv forwards a store's errors, so re-emitting them here keeps cache
    // failures visible through the listener attached to the cache instance.
    for (const store of [primary, ...readers]) {
      store.on('error', (error: unknown) => this.emit('error', error));
    }
  }

  async get<Value>(key: string): Promise<StoredData<Value> | undefined> {
    // A replica that fails is retried on the next healthy one; a replica that
    // answers without the key is a miss for the whole replica set.
    for (let attempt = 0; attempt < this.replicas.length; attempt += 1) {
      const replica = this.nextHealthyReplica();
      if (!replica) break;

      try {
        const value = await replica.store.get<Value>(key);
        if (value !== undefined) return value;
        break;
      } catch {
        // The adapter already emitted the error. Skip this replica for a
        // while instead of paying its connection timeout on every read.
        replica.unhealthyUntil = Date.now() + REPLICA_COOLDOWN_MS;
      }
    }

    // A replica can also miss a key the primary already has when replication
    // has not caught up yet, so the primary is the source of truth on a miss.
    return this.readPrimary<Value>(key);
  }

  set(key: string, value: unknown, ttl?: number) {
    return this.primary.set(key, value, ttl);
  }

  delete(key: string): Promise<boolean> {
    return this.primary.delete(key);
  }

  clear(): Promise<void> {
    return this.primary.clear();
  }

  async disconnect(): Promise<void> {
    await Promise.all(
      [this.primary, ...this.replicas.map((replica) => replica.store)].map(
        (store) => Promise.resolve(store.disconnect?.()),
      ),
    );
  }

  /** The next replica in the rotation that is not in its cooldown window. */
  private nextHealthyReplica(): Replica | undefined {
    const now = Date.now();

    for (let offset = 0; offset < this.replicas.length; offset += 1) {
      const index = (this.nextReader + offset) % this.replicas.length;
      const replica = this.replicas[index];
      if (replica.unhealthyUntil <= now) {
        this.nextReader = (index + 1) % this.replicas.length;
        return replica;
      }
    }

    return undefined;
  }

  /**
   * A cache is an optimization: a failing primary is treated as a miss so the
   * request can continue. The adapter reports the failure through its own
   * `error` event.
   */
  private async readPrimary<Value>(
    key: string,
  ): Promise<StoredData<Value> | undefined> {
    try {
      return await this.primary.get<Value>(key);
    } catch {
      return undefined;
    }
  }
}
