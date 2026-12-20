export interface RateLimitDecision {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

const DEFAULT_MAX_TRACKED_KEYS = 2_000;
const requestHistoryByClient = new Map<string, number[]>();

/**
 * Normalizes a safe, non-PII client key for single-instance burst limiting.
 * Never logs client IP addresses or submitted request text.
 */
export function extractRateLimitClientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp && firstIp.length <= 64) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) {
    return realIp;
  }

  return "local-anonymous";
}

/**
 * Bounded single-instance sliding-window rate limiter.
 *
 * IMPORTANT PRODUCTION LIMITATION:
 * An in-memory Map protects only within a single warm server process and does NOT
 * enforce shared limits across distributed serverless instances on Vercel. Before
 * opening public unauthenticated traffic at scale, pair this route with Vercel
 * Firewall / Edge rate limiting or a distributed store (e.g., Redis / KV).
 */
export function checkAnalyzeRateLimit(
  clientKey: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number = Date.now()
): RateLimitDecision {
  const safeMax = Math.max(1, maxRequests);
  const safeWindow = Math.max(1_000, windowMs);
  const windowStart = nowMs - safeWindow;

  if (
    !requestHistoryByClient.has(clientKey) &&
    requestHistoryByClient.size >= DEFAULT_MAX_TRACKED_KEYS
  ) {
    const oldestKey = requestHistoryByClient.keys().next().value;
    if (oldestKey !== undefined) {
      requestHistoryByClient.delete(oldestKey);
    }
  }

  const existing = requestHistoryByClient.get(clientKey) ?? [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= safeMax) {
    const oldestActive = activeTimestamps[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestActive + safeWindow - nowMs) / 1000)
    );
    requestHistoryByClient.set(clientKey, activeTimestamps);
    return {
      allowed: false,
      limit: safeMax,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  activeTimestamps.push(nowMs);
  requestHistoryByClient.set(clientKey, activeTimestamps);

  return {
    allowed: true,
    limit: safeMax,
    remaining: Math.max(0, safeMax - activeTimestamps.length),
    retryAfterSeconds: 0,
  };
}

export function resetAnalyzeRateLimitStore(): void {
  requestHistoryByClient.clear();
}
