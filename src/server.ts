import app from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { connectDatabase, disconnectDatabase } from "./database/prisma.js";
import { connectRedis, disconnectRedis } from "./redis/redis.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function bootstrap() {
  await connectDatabase();

  try {
    await connectRedis();
  } catch (err) {
    logger.warn(
      { err },
      "Initial Redis connection failed; continuing with graceful degradation",
    );
  }

  const server = app.listen(env.PORT, "0.0.0.0", () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV },
      "Commerce Backend API server listening",
    );
  });

  let shuttingDown = false;

  async function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Graceful shutdown initiated");

    const forceTimer = setTimeout(() => {
      logger.error("Forced shutdown after timeout");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceTimer.unref();

    server.close(async (closeErr) => {
      if (closeErr) {
        logger.error({ err: closeErr }, "HTTP server close error");
      }
      try {
        await disconnectRedis();
        await disconnectDatabase();
        logger.info("Graceful shutdown completed");
        process.exit(0);
      } catch (error) {
        logger.error({ err: error }, "Shutdown cleanup failed");
        process.exit(1);
      }
    });
  }

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

bootstrap().catch((error) => {
  logger.fatal({ err: error }, "Application startup failed");
  process.exit(1);
});
