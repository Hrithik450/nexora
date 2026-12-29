interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

/**
 * Bounded in-memory TTL cache for hot API read paths.
 */
export class MemoryCache<V> {
  private readonly store = new Map<string, CacheEntry<V>>();
  private readonly defaultTtlMs: number;
  private readonly maxSize: number;

  constructor(options: { defaultTtlMs: number; maxSize?: number }) {
    this.defaultTtlMs = options.defaultTtlMs;
    this.maxSize = options.maxSize ?? 5000;
  }

  get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: V, ttlMs = this.defaultTtlMs): void {
    if (this.store.size >= this.maxSize && !this.store.has(key)) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  deleteByPrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  deleteBySubstring(part: string): void {
    for (const key of this.store.keys()) {
      if (key.includes(part)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }
}
