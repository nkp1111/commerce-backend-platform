import { randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { sendError } from "../common/utils/response.js";

export const CSRF_COOKIE_NAME = "csrf_token";
export const CSRF_HEADER_NAME = "x-csrf-token";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function issueCsrfToken(res: Response): string {
  const token = randomBytes(24).toString("base64url");
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false, // readable by SPA to echo back in X-CSRF-Token header
    secure: env.isProduction,
    sameSite: env.COOKIE_SAME_SITE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: "/",
  });
  return token;
}

/**
 * Double-submit cookie CSRF protection for state-changing requests
 * that authenticate via cookies (refresh/logout) when CSRF_ENABLED=true.
 */
export function csrfProtection(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!env.CSRF_ENABLED || SAFE_METHODS.has(req.method)) {
    return next();
  }

  // Only enforce when cookie-based refresh token is being sent
  const hasRefreshCookie = Boolean(req.cookies?.refresh_token);
  if (!hasRefreshCookie) {
    return next();
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (
    typeof cookieToken !== "string" ||
    typeof headerToken !== "string" ||
    cookieToken.length !== headerToken.length
  ) {
    return sendError(res, 403, "AUTHORIZATION_ERROR", "Invalid CSRF token");
  }

  const valid = timingSafeEqual(
    Buffer.from(cookieToken),
    Buffer.from(headerToken),
  );

  if (!valid) {
    return sendError(res, 403, "AUTHORIZATION_ERROR", "Invalid CSRF token");
  }

  return next();
}
