import Redis from "ioredis";
import { getEnv } from "./env";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtUnix: number;
}

interface MemoryBucket {
  timestamps: number[];
}

declare global {
  var __grantAtlasRedis: Redis | null | undefined;
  var __grantAtlasMemoryBuckets: Map<string, MemoryBucket> | undefined;
}

function getRedisClient(): Redis | null {
  if (global.__grantAtlasRedis !== undefined) {
    return global.__grantAtlasRedis;
  }
  const url = getEnv().REDIS_URL;
  if (!url) {
    global.__grantAtlasRedis = null;
    return null;
  }
  try {
    const client = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    client.on("error", () => {
      // Fall back quietly to in-memory limiter if Redis blips in dev.
    });
    global.__grantAtlasRedis = client;
    return client;
  } catch {
    global.__grantAtlasRedis = null;
    return null;
  }
}

export function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitResult {
  if (!global.__grantAtlasMemoryBuckets) {
    global.__grantAtlasMemoryBuckets = new Map();
  }
  const store = global.__grantAtlasMemoryBuckets;
  const bucket = store.get(key) ?? { timestamps: [] };
  const cutoff = nowMs - windowMs;
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  const allowed = bucket.timestamps.length < limit;
  if (allowed) {
    bucket.timestamps.push(nowMs);
  }
  store.set(key, bucket);

  // Light opportunistic pruning so memory never grows unbounded
  if (store.size > 10_000) {
    const firstKey = store.keys().next().value;
    if (firstKey) store.delete(firstKey);
  }

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    resetAtUnix: Math.ceil((nowMs + windowMs) / 1000),
  };
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds = 60,
): Promise<RateLimitResult> {
  const windowMs = windowSeconds * 1000;
  const nowMs = Date.now();
  const redis = getRedisClient();

  if (!redis) {
    return checkMemoryRateLimit(key, limit, windowMs, nowMs);
  }

  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    const rKey = `rl:${key}`;
    const member = `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;
    const results = await redis
      .multi()
      .zremrangebyscore(rKey, 0, nowMs - windowMs)
      .zadd(rKey, nowMs, member)
      .zcard(rKey)
      .expire(rKey, windowSeconds + 5)
      .exec();

    const count = Number(results?.[2]?.[1] ?? 1);
    const allowed = count <= limit;
    if (!allowed) {
      await redis.zrem(rKey, member);
    }

    return {
      allowed,
      limit,
      remaining: Math.max(0, limit - Math.min(count, limit)),
      resetAtUnix: Math.ceil((nowMs + windowMs) / 1000),
    };
  } catch {
    return checkMemoryRateLimit(key, limit, windowMs, nowMs);
  }
}

export function rateLimitHeaders(res: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Limit": String(res.limit),
    "X-RateLimit-Remaining": String(res.remaining),
    "X-RateLimit-Reset": String(res.resetAtUnix),
    ...(res.allowed ? {} : { "Retry-After": String(Math.max(1, res.resetAtUnix - Math.floor(Date.now() / 1000))) }),
  };
}

export function extractClientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    return fwd.split(",")[0]?.trim() || "unknown";
  }
  return headers.get("x-real-ip")?.trim() || "local";
}
