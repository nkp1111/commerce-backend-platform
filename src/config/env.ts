import "dotenv/config";
import { z } from "zod";

const booleanString = z.union([z.boolean(), z.string()]).transform((val) => {
  if (typeof val === "boolean") return val;
  return val.toLowerCase() === "true" || val === "1";
});

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  APP_NAME: z.string().default("commerce-backend-platform"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

  REDIS_URL: z.string().min(1, "REDIS_URL is required"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16, "JWT_ACCESS_SECRET must be at least 16 characters")
    .default("dev-only-jwt-secret-change-in-production-32bytes"),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_ISSUER: z.string().default("commerce-api"),
  JWT_AUDIENCE: z.string().default("commerce-client"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),

  COOKIE_SECRET: z.string().default("dev-only-cookie-secret-change-me"),
  COOKIE_DOMAIN: z.string().optional().default(""),
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
  CSRF_ENABLED: booleanString.default(false),

  CORS_ALLOWED_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:5173"),

  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(60),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(10),

  BODY_SIZE_LIMIT: z.string().default("1mb"),
  MAX_FILE_SIZE_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(10 * 1024 * 1024),

  AWS_REGION: z.string().default("us-east-1"),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_ENDPOINT_URL: z.string().optional().default(""),
  S3_BUCKET_NAME: z.string().default("commerce-uploads-dev"),
  S3_FORCE_PATH_STYLE: booleanString.default(false),
  S3_PRESIGN_EXPIRES_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(300),
  SQS_ORDER_EVENTS_QUEUE_URL: z.string().optional().default(""),
  SQS_ORDER_EVENTS_DLQ_URL: z.string().optional().default(""),

  OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().min(200).default(2000),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().min(1).max(100).default(20),
  SQS_POLL_WAIT_SECONDS: z.coerce.number().int().min(0).max(20).default(10),
  SQS_MAX_MESSAGES: z.coerce.number().int().min(1).max(10).default(10),
  SQS_VISIBILITY_TIMEOUT_SECONDS: z.coerce
    .number()
    .int()
    .min(5)
    .max(43200)
    .default(30),

  PAYMENT_PROVIDER: z.enum(["mock"]).default("mock"),
  PAYMENT_WEBHOOK_SECRET: z
    .string()
    .min(16)
    .default("dev-only-webhook-secret-change-in-production"),

  EMAIL_PROVIDER: z.enum(["console"]).default("console"),
  EMAIL_FROM: z.string().email().default("no-reply@commerce.local"),
});

const parsed = envSchema.parse(process.env);

// Fail fast in production if insecure default secrets are left unchanged
if (parsed.NODE_ENV === "production") {
  if (parsed.JWT_ACCESS_SECRET.startsWith("dev-only-")) {
    throw new Error("JWT_ACCESS_SECRET must be explicitly set in production");
  }
  if (parsed.PAYMENT_WEBHOOK_SECRET.startsWith("dev-only-")) {
    throw new Error(
      "PAYMENT_WEBHOOK_SECRET must be explicitly set in production",
    );
  }
  if (parsed.JWT_ACCESS_SECRET.length < 32) {
    throw new Error(
      "JWT_ACCESS_SECRET must be at least 32 characters in production",
    );
  }
  if (
    parsed.COOKIE_SECRET.startsWith("dev-only-") ||
    parsed.COOKIE_SECRET.length < 32
  ) {
    throw new Error(
      "COOKIE_SECRET must be explicitly set (min 32 chars) in production",
    );
  }
}

export const env = {
  ...parsed,
  corsAllowedOrigins: parsed.CORS_ALLOWED_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  isProduction: parsed.NODE_ENV === "production",
  isTest: parsed.NODE_ENV === "test",
};

export type Env = typeof env;
