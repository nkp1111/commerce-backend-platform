import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../modules/auth/token.service.js";
import type { UserRoleType } from "../common/types/index.js";
import { sendError } from "../common/utils/response.js";

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    return sendError(
      res,
      401,
      "AUTHENTICATION_ERROR",
      "Authentication required",
    );
  }

  try {
    const token = header.slice("Bearer ".length).trim();
    const payload = verifyAccessToken(token);

    if (
      typeof payload === "string" ||
      !payload.sub ||
      (payload.role !== "CUSTOMER" && payload.role !== "ADMIN")
    ) {
      return sendError(
        res,
        401,
        "AUTHENTICATION_ERROR",
        "Invalid access token",
      );
    }

    req.user = {
      id: payload.sub,
      role: payload.role as UserRoleType,
    };

    return next();
  } catch {
    return sendError(
      res,
      401,
      "AUTHENTICATION_ERROR",
      "Invalid or expired access token",
    );
  }
}

export function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return next();
  }

  try {
    const token = header.slice("Bearer ".length).trim();
    const payload = verifyAccessToken(token);
    if (
      typeof payload !== "string" &&
      payload.sub &&
      (payload.role === "CUSTOMER" || payload.role === "ADMIN")
    ) {
      req.user = {
        id: payload.sub,
        role: payload.role as UserRoleType,
      };
    }
  } catch {
    // Ignore invalid optional token and continue unauthenticated
  }

  return next();
}
