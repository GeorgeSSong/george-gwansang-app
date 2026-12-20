/**
 * 아주 가벼운 인메모리 레이트 리밋 (서버리스 인스턴스 단위).
 * 운영 트래픽이 커지면 Vercel Firewall / Upstash Ratelimit 등으로 교체하는 것을 권장합니다.
 */

const buckets = new Map<string, number[]>();
const MAX_BUCKETS = 5000;

export interface RateLimitResult {
  ok: boolean;
  retryAfterSec: number;
  remaining: number;
}

export function checkRateLimit(
  key: string,
  limit = 15,
  windowMs = 10 * 60 * 1000,
): RateLimitResult {
  const now = Date.now();
  if (buckets.size > MAX_BUCKETS) {
    for (const [k, stamps] of buckets) {
      if (stamps.every((t) => now - t > windowMs)) buckets.delete(k);
    }
  }
  const fresh = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (fresh.length >= limit) {
    const oldest = fresh[0] ?? now;
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)),
      remaining: 0,
    };
  }
  fresh.push(now);
  buckets.set(key, fresh);
  return { ok: true, retryAfterSec: 0, remaining: limit - fresh.length };
}
