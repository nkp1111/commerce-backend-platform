import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError } from "../common/errors/app-error.js";
import { logger } from "../config/logger.js";
import { env } from "../config/env.js";
import { sendError } from "../common/utils/response.js";

interface PrismaLikeError {
  code?: string;
  meta?: Record<string, unknown>;
}

export function errorMiddleware(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof AppError) {
    if (!error.isOperational || error.statusCode >= 500) {
      logger.error(
        { err: error, requestId: req.requestId, path: req.originalUrl },
        "Operational error",
      );
    }
    return sendError(
      res,
      error.statusCode,
      error.code,
      error.message,
      error.details,
    );
  }

  if (error instanceof ZodError) {
    return sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Invalid request",
      error.issues.map((i) => ({
        path: i.path.join("."),
        message: i.message,
      })),
    );
  }

  // Handle malformed JSON body from express.json()
  if (
    error instanceof SyntaxError &&
    "status" in error &&
    (error as { status?: number }).status === 400
  ) {
    return sendError(res, 400, "BAD_REQUEST", "Malformed JSON request body");
  }

  // Handle Prisma known request errors without leaking DB internals
  const prismaErr = error as PrismaLikeError;
  if (typeof prismaErr?.code === "string" && prismaErr.code.startsWith("P")) {
    switch (prismaErr.code) {
      case "P2002":
        return sendError(
          res,
          409,
          "CONFLICT",
          "A record with the provided unique value already exists",
        );
      case "P2025":
        return sendError(res, 404, "NOT_FOUND", "Requested resource not found");
      case "P2003":
        return sendError(
          res,
          409,
          "CONFLICT",
          "Operation violates a relational constraint",
        );
      case "P2034":
        return sendError(
          res,
          409,
          "CONFLICT",
          "Concurrent transaction conflict. Please retry.",
        );
      default:
        break;
    }
  }

  logger.error(
    {
      err: error,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
    },
    "Unhandled server error",
  );

  return sendError(
    res,
    500,
    "INTERNAL_ERROR",
    "Internal server error",
    env.isProduction ? undefined : { requestId: req.requestId },
  );
}
