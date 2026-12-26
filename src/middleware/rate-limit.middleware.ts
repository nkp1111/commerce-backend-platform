import type { Request, Response, NextFunction } from "express";
import { isRedisReady, redisClient } from "../redis/redis.js";
import { logger } from "../config/logger.js";
import { REDIS_KEYS } from "../common/constants/index.js";
import { sendError } from "../common/utils/response.js";

/**
 * Atomic fixed-window counter in Redis.
 * Ensures INCR and EXPIRE execute atomically so keys never linger without TTL.
 */
const RATE_LIMIT_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
return { current, ttl }
`;

export interface RateLimitOptions {
  namespace: string;
  windowSeconds: number;
  maxRequests: number;
  /**
   * "open": allow traffic if Redis is down (used for general read APIs).
   * "closed": reject with 503 if Redis is down (used for brute-force sensitive endpoints like login).
   */
  failureMode: "open" | "closed";
  keyGenerator?: (req: Request) => string;
}

export function createRateLimiter(options: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const identifier = options.keyGenerator
      ? options.keyGenerator(req)
      : req.ip || "unknown";
    const key = `${REDIS_KEYS.rateLimitPrefix}${options.namespace}:${identifier}`;

    if (!isRedisReady()) {
      if (options.failureMode === "closed") {
        logger.error(
          { namespace: options.namespace, requestId: req.requestId },
          "Rate limiter fail-closed: Redis unavailable",
        );
        return sendError(
          res,
          503,
          "SERVICE_UNAVAILABLE",
          "Service temporarily unavailable",
        );
      }
      return next();
    }

    try {
      const result = (await redisClient.eval(RATE_LIMIT_LUA, {
        keys: [key],
        arguments: [String(options.windowSeconds)],
      })) as [number, number];

      const current = Number(result[0]);
      const ttl = Math.max(0, Number(result[1]));
      const remaining = Math.max(0, options.maxRequests - current);

      res.setHeader("X-RateLimit-Limit", String(options.maxRequests));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(ttl));

      if (current > options.maxRequests) {
        res.setHeader("Retry-After", String(ttl));
        return sendError(
          res,
          429,
          "RATE_LIMIT_EXCEEDED",
          "Too many requests. Please try again later.",
          { retryAfterSeconds: ttl },
        );
      }

      return next();
    } catch (err) {
      logger.warn(
        { err, namespace: options.namespace, requestId: req.requestId },
        "Redis rate limiter error",
      );
      if (options.failureMode === "closed") {
        return sendError(
          res,
          503,
          "SERVICE_UNAVAILABLE",
          "Service temporarily unavailable",
        );
      }
      return next();
    }
  };
}
