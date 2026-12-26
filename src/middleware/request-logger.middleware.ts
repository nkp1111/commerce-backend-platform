import type { Request, Response, NextFunction } from "express";
import { logger } from "../config/logger.js";
import { metrics } from "../config/metrics.js";

export function requestLoggerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    metrics.recordHttpRequest(res.statusCode, durationMs);

    // Skip verbose logs for health probes unless failing
    if (
      (req.path === "/health/live" || req.path === "/health/ready") &&
      res.statusCode < 400
    ) {
      return;
    }

    const level =
      res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";

    logger[level](
      {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        userId: req.user?.id,
        ip: req.ip,
      },
      "HTTP request completed",
    );
  });

  next();
}
