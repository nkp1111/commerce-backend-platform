import type { Request, Response } from "express";
import { sendError } from "../common/utils/response.js";

export function notFoundMiddleware(req: Request, res: Response) {
  return sendError(
    res,
    404,
    "NOT_FOUND",
    `Route ${req.method} ${req.originalUrl} not found`,
  );
}
