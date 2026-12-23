import { createClient } from "redis";
import { env } from "../config/env.js";

export const redisClient = createClient({
  url: env.REDIS_URL,
});

redisClient.on("error", (error) => {
  console.error("Redis connection error:", error);
});

export async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  await redisClient.ping();

  console.log("Redis connected");
}

export async function disconnectRedis() {
  if (redisClient.isOpen) {
    await redisClient.quit();
  }

  console.log("Redis disconnected");
}
