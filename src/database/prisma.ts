import { prisma, closePgPool } from "./prisma-client.js";
import { logger } from "../config/logger.js";

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  logger.info("PostgreSQL connected");
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  await closePgPool();
  logger.info("PostgreSQL disconnected");
}
