// Configure test environment BEFORE importing app / env / prisma / redis
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgresql://app:app_password@localhost:5433/commerce";
process.env.REDIS_URL =
  process.env.TEST_REDIS_URL ??
  process.env.REDIS_URL ??
  "redis://localhost:6379/1";
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET ??
  "integration-test-jwt-secret-must-be-32-chars";
process.env.PAYMENT_WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET ??
  "integration-test-webhook-secret-32-chars";
process.env.AUTH_RATE_LIMIT_MAX_REQUESTS =
  process.env.AUTH_RATE_LIMIT_MAX_REQUESTS ?? "5";
process.env.RATE_LIMIT_MAX_REQUESTS =
  process.env.RATE_LIMIT_MAX_REQUESTS ?? "200";
process.env.S3_BUCKET_NAME =
  process.env.S3_BUCKET_NAME ?? "commerce-uploads-test";
process.env.S3_FORCE_PATH_STYLE = "true";
process.env.AWS_ENDPOINT_URL =
  process.env.AWS_ENDPOINT_URL ?? "http://localhost:4566";
process.env.AWS_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID ?? "test";
process.env.AWS_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY ?? "test";

export async function resetDatabase(prisma: {
  $executeRawUnsafe: (query: string) => Promise<unknown>;
}) {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "notifications",
      "processed_messages",
      "outbox_events",
      "idempotency_records",
      "payments",
      "order_items",
      "orders",
      "cart_items",
      "carts",
      "files",
      "products",
      "categories",
      "RefreshToken",
      "users"
    RESTART IDENTITY CASCADE;
  `);
}

export async function resetRedis(redisClient: {
  isOpen: boolean;
  flushDb: () => Promise<string>;
}) {
  if (redisClient.isOpen) {
    await redisClient.flushDb();
  }
}
