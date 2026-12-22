/**
 * Distributed + Bounded In-Memory Rate Limiter.
 *
 * Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are set (recommended for multi-instance production).
 * Falls back cleanly to a bounded in-memory sliding-window limiter otherwise.
 */
export class SlidingWindowRateLimiter {
  private readonly store = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxPerKey: number;
  private readonly maxKeys: number;
  private readonly prefix: string;
  private lastCleanup = Date.now();

  constructor(options: { windowMs: number; maxPerKey: number; maxKeys?: number; prefix?: string }) {
    this.windowMs = options.windowMs;
    this.maxPerKey = options.maxPerKey;
    this.maxKeys = options.maxKeys ?? 5000;
    this.prefix = options.prefix ?? 'rl';
  }

  private prune(now: number) {
    const windowStart = now - this.windowMs;
    for (const [key, timestamps] of this.store.entries()) {
      const recent = timestamps.filter((ts) => ts >= windowStart);
      if (recent.length === 0) {
        this.store.delete(key);
      } else {
        this.store.set(key, recent);
      }
    }

    if (this.store.size > this.maxKeys) {
      const excess = this.store.size - this.maxKeys;
      const keys = this.store.keys();
      for (let i = 0; i < excess; i++) {
        const next = keys.next();
        if (next.done) break;
        this.store.delete(next.value);
      }
    }

    this.lastCleanup = now;
  }

  private hasUpstashConfig(): boolean {
    return Boolean(
      process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
    );
  }

  /**
   * Async rate limit check + increment backed by Upstash Redis when configured.
   * Use this in server actions / route handlers for multi-instance consistency.
   */
  async consume(key: string): Promise<{ allowed: boolean; retryAfterMs: number; backend: 'redis' | 'memory' }> {
    if (this.hasUpstashConfig()) {
      const url = process.env.UPSTASH_REDIS_REST_URL!.trim().replace(/\/$/, '');
      const token = process.env.UPSTASH_REDIS_REST_TOKEN!.trim();
      const windowSec = Math.max(1, Math.ceil(this.windowMs / 1000));
      const redisKey = `${this.prefix}:${key}`;

      try {
        const res = await fetch(`${url}/pipeline`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify([
            ['INCR', redisKey],
            ['EXPIRE', redisKey, windowSec, 'NX'],
            ['TTL', redisKey],
          ]),
          signal: AbortSignal.timeout(3000),
        });

        if (res.ok) {
          const data = (await res.json()) as Array<{ result?: number }>;
          const count = Number(data?.[0]?.result ?? 0);
          const ttlSec = Math.max(0, Number(data?.[2]?.result ?? windowSec));
          return {
            allowed: count <= this.maxPerKey,
            retryAfterMs: count <= this.maxPerKey ? 0 : ttlSec * 1000,
            backend: 'redis',
          };
        }
      } catch (err) {
        console.warn('Upstash Redis rate limiter unreachable, falling back to memory:', err);
      }
    }

    const result = this.check(key);
    if (result.allowed) {
      this.record(key);
    }
    return { ...result, backend: 'memory' };
  }

  check(key: string): { allowed: boolean; retryAfterMs: number } {
    const now = Date.now();
    if (now - this.lastCleanup > Math.min(this.windowMs, 60_000) || this.store.size > this.maxKeys) {
      this.prune(now);
    }

    const windowStart = now - this.windowMs;
    const recent = (this.store.get(key) ?? []).filter((ts) => ts >= windowStart);

    if (recent.length >= this.maxPerKey) {
      const oldest = recent[0];
      return {
        allowed: false,
        retryAfterMs: Math.max(0, oldest + this.windowMs - now),
      };
    }

    return { allowed: true, retryAfterMs: 0 };
  }

  record(key: string) {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const recent = (this.store.get(key) ?? []).filter((ts) => ts >= windowStart);
    recent.push(now);
    this.store.set(key, recent);
  }
}

export const E164_PHONE_REGEX = /^\+[1-9]\d{1,14}$/;

export function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim();
  const normalized = trimmed.startsWith('+') ? trimmed : `+${trimmed}`;
  if (!E164_PHONE_REGEX.test(normalized)) {
    throw new Error(
      `Invalid phone number format. Number must be in E.164 format with country code (e.g., +919876543210).`
    );
  }
  return normalized;
}
