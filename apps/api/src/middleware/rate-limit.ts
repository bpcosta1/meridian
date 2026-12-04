import type { MiddlewareHandler } from "hono";
import { tooManyRequests } from "../lib/errors";
import type { AppEnv } from "../lib/openapi";

interface WindowRecord {
  timestamps: number[];
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  hostedMaxRequests?: number;
  keyPrefix?: string;
}

export function createRateLimiter(options: RateLimitOptions): MiddlewareHandler<AppEnv> {
  const buckets = new Map<string, WindowRecord>();
  let lastCleanup = Date.now();

  return async (c, next) => {
    const deps = c.get("deps");
    if (!deps?.config.RATE_LIMIT_ENABLED) {
      await next();
      return;
    }

    const now = Date.now();
    if (now - lastCleanup > options.windowMs * 2) {
      for (const [k, rec] of buckets.entries()) {
        const recent = rec.timestamps.filter((t) => now - t < options.windowMs);
        if (recent.length === 0) {
          buckets.delete(k);
        } else {
          rec.timestamps = recent;
        }
      }
      lastCleanup = now;
    }

    const ip =
      c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
      c.req.header("x-real-ip") ||
      "local";
    const key = `${options.keyPrefix ?? "global"}:${ip}`;
    const limit =
      deps.config.DEPLOYMENT_MODE === "hosted" && options.hostedMaxRequests !== undefined
        ? options.hostedMaxRequests
        : options.maxRequests;

    const record = buckets.get(key) ?? { timestamps: [] };
    record.timestamps = record.timestamps.filter((t) => now - t < options.windowMs);

    if (record.timestamps.length >= limit) {
      const oldest = record.timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((options.windowMs - (now - oldest)) / 1000));
      c.header("Retry-After", String(retryAfterSeconds));
      throw tooManyRequests("Rate limit exceeded. Please try again shortly.");
    }

    record.timestamps.push(now);
    buckets.set(key, record);

    c.header("X-RateLimit-Limit", String(limit));
    c.header("X-RateLimit-Remaining", String(Math.max(0, limit - record.timestamps.length)));
    await next();
  };
}
