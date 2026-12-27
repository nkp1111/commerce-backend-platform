import type { Request, Response, NextFunction } from "express";
import type { z } from "zod";
import { sendError } from "../common/utils/response.js";

function formatZodIssues(error: z.ZodError) {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
    code: issue.code,
  }));
}

export function validateBody<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Invalid request body",
        formatZodIssues(result.error),
      );
    }
    req.body = result.data;
    return next();
  };
}

export function validateParams<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Invalid path parameters",
        formatZodIssues(result.error),
      );
    }
    Object.assign(req.params, result.data);
    return next();
  };
}

export function validateQuery<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        "Invalid query parameters",
        formatZodIssues(result.error),
      );
    }
    res.locals.query = result.data;
    return next();
  };
}
