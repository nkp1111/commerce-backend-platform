import { prisma } from "./prisma-client.js";

export async function connectDatabase() {
  await prisma.$connect();

  await prisma.$queryRaw`SELECT 1`;

  console.log("PostgreSQL connected");
}

export async function disconnectDatabase() {
  await prisma.$disconnect();

  console.log("PostgreSQL disconnected");
}
