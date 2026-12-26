import { connectDatabase, disconnectDatabase } from "../database/prisma.js";
import { connectRedis, disconnectRedis } from "../redis/redis.js";
import { logger } from "../config/logger.js";
import { OutboxRelayWorker } from "./outbox.worker.js";
import { NotificationConsumerWorker } from "./notification.worker.js";

async function bootstrapWorkers() {
  await connectDatabase();
  await connectRedis().catch((err) => {
    logger.warn(
      { err },
      "Worker starting without Redis (non-fatal for outbox/SQS processing)",
    );
  });

  const outboxWorker = new OutboxRelayWorker();
  const notificationWorker = new NotificationConsumerWorker();

  outboxWorker.start();
  notificationWorker.start();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down workers gracefully");
    outboxWorker.stop();
    await notificationWorker.stop();
    await disconnectRedis().catch(() => {});
    await disconnectDatabase().catch(() => {});
    process.exit(0);
  };

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

bootstrapWorkers().catch((err) => {
  logger.fatal({ err }, "Worker startup failed");
  process.exit(1);
});
