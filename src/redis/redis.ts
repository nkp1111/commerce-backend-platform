import { randomUUID } from "node:crypto";
import { createClient } from "redis";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { metrics } from "../config/metrics.js";
import { REDIS_KEYS } from "../common/constants/index.js";

export const redisClient = createClient({
  url: env.REDIS_URL,
  socket: {
    reconnectStrategy(retries) {
      if (retries > 10) {
        return new Error("Redis max reconnection attempts exceeded");
      }
      return Math.min(retries * 100, 2000);
    },
  },
});

redisClient.on("error", (error) => {
  logger.error({ err: error }, "Redis connection error");
});

redisClient.on("reconnecting", () => {
  logger.warn("Redis reconnecting");
});

export function isRedisReady(): boolean {
  return redisClient.isOpen && redisClient.isReady;
}

export async function connectRedis(): Promise<void> {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
  await redisClient.ping();
  logger.info("Redis connected");
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient.isOpen) {
    await redisClient.quit();
  }
  logger.info("Redis disconnected");
}

const NEGATIVE_SENTINEL = "__NULL__";

/**
 * Cache-aside helper with:
 * - negative caching for null lookups
 * - basic stampede protection using a short Redis NX lock
 * - graceful degradation when Redis is unavailable (fails open to loader)
 */
export async function cacheGetOrSet<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T | null>,
  options?: { negativeTtlSeconds?: number },
): Promise<T | null> {
  if (isRedisReady()) {
    try {
      const cached = await redisClient.get(key);
      if (cached !== null) {
        metrics.cacheHits += 1;
        if (cached === NEGATIVE_SENTINEL) return null;
        return JSON.parse(cached) as T;
      }
      metrics.cacheMisses += 1;
    } catch (err) {
      metrics.cacheErrors += 1;
      logger.warn({ err, key }, "Redis cache read failed; falling back to DB");
      return loader();
    }
  } else {
    metrics.cacheMisses += 1;
    return loader();
  }

  const lockKey = `${REDIS_KEYS.lockPrefix}cache:${key}`;
  const lockToken = randomUUID();
  let acquired = false;

  try {
    const result = await redisClient.set(lockKey, lockToken, {
      NX: true,
      EX: 5,
    });
    acquired = result === "OK";
  } catch {
    acquired = false;
  }

  // If another request is already populating this cache key, wait briefly and re-read
  if (!acquired && isRedisReady()) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    try {
      const retry = await redisClient.get(key);
      if (retry !== null) {
        metrics.cacheHits += 1;
        if (retry === NEGATIVE_SENTINEL) return null;
        return JSON.parse(retry) as T;
      }
    } catch {
      // Fall through to DB loader
    }
  }

  try {
    const data = await loader();
    if (isRedisReady()) {
      try {
        if (data === null) {
          const negTtl = options?.negativeTtlSeconds ?? 30;
          await redisClient.set(key, NEGATIVE_SENTINEL, { EX: negTtl });
        } else {
          await redisClient.set(key, JSON.stringify(data), { EX: ttlSeconds });
        }
      } catch (err) {
        metrics.cacheErrors += 1;
        logger.warn({ err, key }, "Redis cache write failed");
      }
    }
    return data;
  } finally {
    if (acquired) {
      await releaseDistributedLock(lockKey, lockToken);
    }
  }
}

export async function cacheDel(key: string): Promise<void> {
  if (!isRedisReady()) return;
  try {
    await redisClient.del(key);
  } catch (err) {
    metrics.cacheErrors += 1;
    logger.warn({ err, key }, "Redis cache delete failed");
  }
}

export async function getCacheVersion(versionKey: string): Promise<string> {
  if (!isRedisReady()) return "0";
  try {
    const version = await redisClient.get(versionKey);
    if (!version) {
      await redisClient.set(versionKey, "1", { NX: true });
      return "1";
    }
    return version;
  } catch (err) {
    metrics.cacheErrors += 1;
    logger.warn({ err, versionKey }, "Failed reading Redis cache version");
    return "0";
  }
}

export async function bumpCacheVersion(versionKey: string): Promise<void> {
  if (!isRedisReady()) return;
  try {
    await redisClient.incr(versionKey);
  } catch (err) {
    metrics.cacheErrors += 1;
    logger.warn({ err, versionKey }, "Failed bumping Redis cache version");
  }
}

const RELEASE_LOCK_LUA = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
else
  return 0
end
`;

export async function acquireDistributedLock(
  key: string,
  ttlSeconds: number,
): Promise<string | null> {
  if (!isRedisReady()) return null;
  const token = randomUUID();
  try {
    const res = await redisClient.set(key, token, { NX: true, EX: ttlSeconds });
    return res === "OK" ? token : null;
  } catch (err) {
    logger.warn({ err, key }, "Failed acquiring Redis lock");
    return null;
  }
}

export async function releaseDistributedLock(
  key: string,
  token: string,
): Promise<void> {
  if (!isRedisReady()) return;
  try {
    await redisClient.eval(RELEASE_LOCK_LUA, {
      keys: [key],
      arguments: [token],
    });
  } catch (err) {
    logger.warn({ err, key }, "Failed releasing Redis lock");
  }
}

export async function publishDomainEvent(
  eventType: string,
  payload: Record<string, unknown>,
): Promise<void> {
  if (!isRedisReady()) return;
  try {
    await redisClient.publish(
      REDIS_KEYS.pubsubChannel,
      JSON.stringify({
        eventType,
        payload,
        timestamp: new Date().toISOString(),
      }),
    );
  } catch (err) {
    logger.warn({ err, eventType }, "Redis Pub/Sub publish failed");
  }
}
