export type CacheClock = () => number;

interface CacheEntry<Cached> {
  value: Cached;
  expiresAt: number;
}

export interface ResponseCacheOptions {
  maxEntries?: number;
  now?: CacheClock;
}

export class ResponseCache<Cached = unknown> {
  private readonly entries = new Map<string, CacheEntry<Cached>>();
  private readonly maxEntries: number;
  private readonly now: CacheClock;

  constructor(options: ResponseCacheOptions = {}) {
    this.maxEntries = options.maxEntries ?? 500;
    this.now = options.now ?? Date.now;
  }

  get size(): number {
    return this.entries.size;
  }

  get(key: string): Cached | undefined {
    const entry = this.entries.get(key);

    if (!entry) {
      return undefined;
    }

    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }

    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: Cached, ttlSeconds: number): void {
    if (ttlSeconds <= 0) {
      return;
    }

    this.entries.delete(key);
    this.entries.set(key, {
      value,
      expiresAt: this.now() + ttlSeconds * 1000,
    });

    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) {
        return;
      }
      this.entries.delete(oldestKey);
    }
  }

  clear(): void {
    this.entries.clear();
  }
}
