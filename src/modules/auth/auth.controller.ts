import type { Request, Response } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../common/errors/app-error.js";
import { sendSuccess } from "../../common/utils/response.js";
import {
  CSRF_COOKIE_NAME,
  issueCsrfToken,
} from "../../middleware/csrf.middleware.js";
import { authService } from "./auth.service.js";

const REFRESH_COOKIE_NAME = "refresh_token";

function setRefreshCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.COOKIE_SAME_SITE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: "/api/v1/auth",
    expires: expiresAt,
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.COOKIE_SAME_SITE,
    domain: env.COOKIE_DOMAIN || undefined,
    path: "/api/v1/auth",
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    path: "/",
    domain: env.COOKIE_DOMAIN || undefined,
  });
}

function extractRefreshToken(req: Request): string | undefined {
  return req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE_NAME];
}

export const authController = {
  async register(req: Request, res: Response) {
    const result = await authService.register({
      ...req.body,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    setRefreshCookie(res, result.refreshToken, result.expiresAt);
    const csrfToken = env.CSRF_ENABLED ? issueCsrfToken(res) : undefined;

    return sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        ...(csrfToken ? { csrfToken } : {}),
      },
      { statusCode: 201, message: "User registered successfully" },
    );
  },

  async login(req: Request, res: Response) {
    const result = await authService.login({
      ...req.body,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    setRefreshCookie(res, result.refreshToken, result.expiresAt);
    const csrfToken = env.CSRF_ENABLED ? issueCsrfToken(res) : undefined;

    return sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        ...(csrfToken ? { csrfToken } : {}),
      },
      { message: "Login successful" },
    );
  },

  async refresh(req: Request, res: Response) {
    const token = extractRefreshToken(req);
    const result = await authService.refresh(token, {
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    setRefreshCookie(res, result.refreshToken, result.expiresAt);
    const csrfToken = env.CSRF_ENABLED ? issueCsrfToken(res) : undefined;

    return sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        ...(csrfToken ? { csrfToken } : {}),
      },
      { message: "Token refreshed successfully" },
    );
  },

  async logout(req: Request, res: Response) {
    const token = extractRefreshToken(req);
    const result = await authService.logout(token);
    clearAuthCookies(res);
    return sendSuccess(res, result, { message: result.message });
  },

  async logoutAll(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(
        "Authentication required",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    const result = await authService.logoutAll(req.user.id);
    clearAuthCookies(res);
    return sendSuccess(res, result, { message: result.message });
  },
};
