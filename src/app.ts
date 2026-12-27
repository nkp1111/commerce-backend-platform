import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";

import { env } from "./config/env.js";
import { openApiSpec } from "./config/openapi.js";
import routes from "./routes/index.js";
import healthRoutes from "./health/health.routes.js";
import { requestIdMiddleware } from "./middleware/request-id.middleware.js";
import { requestLoggerMiddleware } from "./middleware/request-logger.middleware.js";
import { createRateLimiter } from "./middleware/rate-limit.middleware.js";
import { notFoundMiddleware } from "./middleware/not-found.middleware.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { AppError } from "./common/errors/app-error.js";
import { sendSuccess } from "./common/utils/response.js";

const app = express();

// Trust first proxy hop (ALB / reverse proxy) for accurate req.ip
app.set("trust proxy", 1);

// Security headers
app.use(helmet());

// Strict CORS allowlist
app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser requests (curl, server-to-server, health checks)
      if (!origin || env.corsAllowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(
        new AppError("Origin not allowed by CORS", 403, "AUTHORIZATION_ERROR"),
      );
    },
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Idempotency-Key",
      "X-Request-Id",
      "X-CSRF-Token",
      "X-Webhook-Signature",
    ],
    exposedHeaders: ["X-Request-Id", "Idempotency-Replayed"],
  }),
);

// Correlation ID & structured logging
app.use(requestIdMiddleware);
app.use(requestLoggerMiddleware);

// Request body parsing with size limit + rawBody retention for HMAC webhook verification
app.use(
  express.json({
    limit: env.BODY_SIZE_LIMIT,
    verify: (req, _res, buf) => {
      (req as express.Request).rawBody = Buffer.from(buf);
    },
  }),
);
app.use(cookieParser(env.COOKIE_SECRET));

// General API rate limiter (fails open if Redis is unavailable to protect availability)
const apiRateLimiter = createRateLimiter({
  namespace: "api:global",
  windowSeconds: env.RATE_LIMIT_WINDOW_SECONDS,
  maxRequests: env.RATE_LIMIT_MAX_REQUESTS,
  failureMode: "open",
});

app.get("/", (_req, res) => {
  return sendSuccess(
    res,
    {
      name: env.APP_NAME,
      version: "1.0.0",
      docs: "/api/docs",
      health: {
        live: "/health/live",
        ready: "/health/ready",
      },
    },
    { message: "Commerce Backend API" },
  );
});

// Health & metrics (unthrottled for load balancer probes)
app.use(healthRoutes);

// OpenAPI / Swagger UI
app.get("/api/docs.json", (_req, res) => {
  res.json(openApiSpec);
});
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiSpec));

// Versioned REST API
app.use("/api/v1", apiRateLimiter, routes);

// 404 & central error handler
app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
