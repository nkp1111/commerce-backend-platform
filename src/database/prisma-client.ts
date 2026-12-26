import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";
import { metrics } from "../config/metrics.js";
import { logger } from "../config/logger.js";

const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: env.DATABASE_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (err) => {
  logger.error({ err }, "Unexpected PostgreSQL pool error");
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({
  adapter,
  log: [
    { emit: "event", level: "query" },
    { emit: "event", level: "error" },
    { emit: "event", level: "warn" },
  ],
});

prisma.$on("query", (event) => {
  metrics.recordDbQuery(event.duration);
  if (event.duration > 500) {
    logger.warn(
      { durationMs: event.duration, query: event.query.slice(0, 200) },
      "Slow database query detected",
    );
  }
});

prisma.$on("error", (event) => {
  logger.error({ message: event.message }, "Prisma client error");
});

prisma.$on("warn", (event) => {
  logger.warn({ message: event.message }, "Prisma client warning");
});

export async function closePgPool(): Promise<void> {
  await pool.end();
}
