import { Router } from "express";
import { env } from "../../config/env.js";
import { sha256Hex } from "../../common/utils/strings.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { validateBody } from "../../middleware/validate.middleware.js";
import { createRateLimiter } from "../../middleware/rate-limit.middleware.js";
import { csrfProtection } from "../../middleware/csrf.middleware.js";
import { authController } from "./auth.controller.js";
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
} from "./password.validate.js";

const router = Router();

// Brute-force sensitive auth limiter fails CLOSED if Redis is unavailable
const loginRateLimiter = createRateLimiter({
  namespace: "auth:login",
  windowSeconds: env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
  maxRequests: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
  failureMode: "closed",
  keyGenerator: (req) => {
    const emailHash =
      typeof req.body?.email === "string"
        ? sha256Hex(req.body.email.trim().toLowerCase()).slice(0, 16)
        : "no-email";
    return `${req.ip || "unknown"}:${emailHash}`;
  },
});

const registerRateLimiter = createRateLimiter({
  namespace: "auth:register",
  windowSeconds: env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
  maxRequests: env.AUTH_RATE_LIMIT_MAX_REQUESTS,
  failureMode: "open",
});

router.post(
  "/register",
  registerRateLimiter,
  validateBody(registerSchema),
  authController.register,
);
router.post(
  "/login",
  loginRateLimiter,
  validateBody(loginSchema),
  authController.login,
);
router.post(
  "/refresh",
  csrfProtection,
  validateBody(refreshSchema),
  authController.refresh,
);
router.post(
  "/logout",
  csrfProtection,
  validateBody(logoutSchema),
  authController.logout,
);
router.post("/logout-all", authenticate, authController.logoutAll);

export default router;
