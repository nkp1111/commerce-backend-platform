import { Router } from "express";
import { prisma } from "../database/prisma-client.js";
import { isRedisReady, redisClient } from "../redis/redis.js";
import { metrics } from "../config/metrics.js";
import { sendSuccess } from "../common/utils/response.js";

const router = Router();

router.get("/health/live", (_req, res) => {
  res.status(200).json({
    status: "alive",
    timestamp: new Date().toISOString(),
  });
});

router.get("/health/ready", async (_req, res) => {
  const checks: Record<string, "ok" | "error"> = {
    postgres: "error",
    redis: "error",
  };

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.postgres = "ok";
  } catch {
    checks.postgres = "error";
  }

  try {
    if (isRedisReady()) {
      await redisClient.ping();
      checks.redis = "ok";
    }
  } catch {
    checks.redis = "error";
  }

  const ready = checks.postgres === "ok" && checks.redis === "ok";
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    checks,
    timestamp: new Date().toISOString(),
  });
});

router.get("/metrics", (_req, res) => {
  return sendSuccess(res, metrics.snapshot(), {
    message: "Service metrics snapshot",
  });
});

export default router;
