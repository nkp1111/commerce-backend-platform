import express from "express";

import routes from "./routes/index.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { prisma } from "./database/prisma-client.js";
import { redisClient } from "./redis/redis.js";

const app = express();

app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    message: "Commerce Backend API",
  });
});

app.get("/health/live", (_req, res) => {
  res.status(200).json({
    status: "alive",
  });
});

app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redisClient.ping();

    return res.status(200).json({
      status: "ready",
    });
  } catch {
    return res.status(503).json({
      status: "not_ready",
    });
  }
});

app.use("/api/v1", routes);

app.use(errorMiddleware);

export default app;
