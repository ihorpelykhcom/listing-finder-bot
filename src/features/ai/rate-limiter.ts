export interface AiRateLimiter {
  checkAndMark(userId: string | number): { allowed: boolean; retryAfterSec: number };
}

export function createAiRateLimiter(cooldownMs = 5_000, now: () => number = () => Date.now()): AiRateLimiter {
  const lastCallByUser = new Map<string, number>();

  return {
    checkAndMark(userId: string | number) {
      const key = String(userId);
      const current = now();
      const prev = lastCallByUser.get(key) ?? 0;
      const elapsed = current - prev;
      if (prev > 0 && elapsed < cooldownMs) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((cooldownMs - elapsed) / 1000)),
        };
      }
      if (lastCallByUser.size > 500) {
        for (const [k, ts] of lastCallByUser) {
          if (current - ts >= cooldownMs) lastCallByUser.delete(k);
        }
      }
      lastCallByUser.set(key, current);
      return { allowed: true, retryAfterSec: 0 };
    },
  };
}
