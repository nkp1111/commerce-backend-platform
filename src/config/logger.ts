import pino from "pino";
import { env } from "./env.js";

const usePretty = !env.isProduction && !env.isTest;

export const logger = pino({
  name: env.APP_NAME,
  level: env.isTest ? "silent" : env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "req.headers['x-csrf-token']",
      "req.headers['x-webhook-signature']",
      "res.headers['set-cookie']",
      "*.password",
      "*.passwordHash",
      "*.accessToken",
      "*.refreshToken",
      "*.tokenHash",
      "*.secret",
      "*.authorization",
      "*.cardNumber",
      "*.cvv",
    ],
    censor: "[REDACTED]",
  },
  base: {
    service: env.APP_NAME,
    env: env.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  ...(usePretty
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            translateTime: "SYS:standard",
            ignore: "pid,hostname",
          },
        },
      }
    : {}),
});
