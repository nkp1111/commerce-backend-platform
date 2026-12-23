import app from "./app.js";
import { env } from "./config/env.js";

import { connectDatabase, disconnectDatabase } from "./database/prisma.js";

import { connectRedis, disconnectRedis } from "./redis/redis.js";

async function bootstrap() {
  await connectDatabase();
  await connectRedis();

  const server = app.listen(env.PORT, "0.0.0.0");

  async function shutdown() {
    server.close(async () => {
      try {
        await disconnectRedis();
        await disconnectDatabase();
        process.exit(0);
      } catch (error) {
        console.error("Shutdown failed:", error);
        process.exit(1);
      }
    });
  }

  process.once("SIGTERM", () => void shutdown());
  process.once("SIGINT", () => void shutdown());
}

bootstrap().catch((error) => {
  console.error("Application startup failed:", error);
  process.exit(1);
});
