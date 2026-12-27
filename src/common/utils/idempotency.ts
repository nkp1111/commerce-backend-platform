import { AppError } from "../errors/app-error.js";
import { DEFAULT_TTL, REDIS_KEYS } from "../constants/index.js";
import { sha256Hex, stableStringify } from "./strings.js";
import { prisma } from "../../database/prisma-client.js";
import {
  acquireDistributedLock,
  releaseDistributedLock,
} from "../../redis/redis.js";
import type { Prisma } from "../../generated/prisma/client.js";

export interface IdempotencyResult<T> {
  replayed: boolean;
  statusCode: number;
  data: T;
}

export function extractIdempotencyKey(headerValue: unknown): string {
  if (typeof headerValue !== "string") {
    throw new AppError(
      "Idempotency-Key header is required",
      400,
      "VALIDATION_ERROR",
    );
  }
  const key = headerValue.trim();
  if (key.length < 1 || key.length > 128) {
    throw new AppError(
      "Idempotency-Key must be between 1 and 128 characters",
      400,
      "VALIDATION_ERROR",
    );
  }
  return key;
}

/**
 * Executes an idempotent operation backed by PostgreSQL's unique constraint
 * on (userId, operation, key). Redis is used only as a fast coordination lock
 * to reduce DB contention; PostgreSQL remains the durable source of truth.
 */
export async function executeIdempotent<T>(params: {
  userId: string;
  operation: string;
  key: string;
  payload: unknown;
  execute: (
    tx: Prisma.TransactionClient,
  ) => Promise<{ statusCode: number; data: T; resourceId?: string }>;
  onCommitted?: (result: T) => Promise<void>;
}): Promise<IdempotencyResult<T>> {
  const { userId, operation, key, payload, execute, onCommitted } = params;
  const requestHash = sha256Hex(stableStringify(payload ?? {}));
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + DEFAULT_TTL.idempotencyHours * 60 * 60 * 1000,
  );
  const lockKey = `${REDIS_KEYS.idempotencyLockPrefix}${userId}:${operation}:${key}`;

  // Fast optional Redis lock for duplicate concurrent requests
  const redisLock = await acquireDistributedLock(
    lockKey,
    DEFAULT_TTL.idempotencyLockSeconds,
  );

  try {
    // Check for an existing durable record first
    const existing = await prisma.idempotencyRecord.findUnique({
      where: {
        userId_operation_key: { userId, operation, key },
      },
    });

    if (existing) {
      if (existing.expiresAt <= now) {
        await prisma.idempotencyRecord.deleteMany({
          where: { id: existing.id },
        });
      } else if (existing.requestHash !== requestHash) {
        throw new AppError(
          "Idempotency key already used with a different request payload",
          409,
          "IDEMPOTENCY_CONFLICT",
        );
      } else if (existing.status === "COMPLETED") {
        return {
          replayed: true,
          statusCode: existing.responseStatus ?? 200,
          data: existing.responseBody as T,
        };
      } else if (
        existing.status === "IN_PROGRESS" &&
        existing.lockedUntil &&
        existing.lockedUntil > now
      ) {
        throw new AppError(
          "A request with this Idempotency-Key is already in progress",
          409,
          "IDEMPOTENCY_IN_PROGRESS",
        );
      } else {
        await prisma.idempotencyRecord.deleteMany({
          where: { id: existing.id },
        });
      }
    }

    // Perform claim + domain mutation + completion atomically in one transaction
    const outcome = await prisma.$transaction(async (tx) => {
      const record = await tx.idempotencyRecord.create({
        data: {
          userId,
          operation,
          key,
          requestHash,
          status: "IN_PROGRESS",
          lockedUntil: new Date(
            Date.now() + DEFAULT_TTL.idempotencyLockSeconds * 1000,
          ),
          expiresAt,
        },
      });

      const execResult = await execute(tx);

      await tx.idempotencyRecord.update({
        where: { id: record.id },
        data: {
          status: "COMPLETED",
          responseStatus: execResult.statusCode,
          responseBody: JSON.parse(
            JSON.stringify(execResult.data),
          ) as Prisma.InputJsonValue,
          resourceId: execResult.resourceId,
          lockedUntil: null,
        },
      });

      return execResult;
    });

    if (onCommitted) {
      await onCommitted(outcome.data);
    }

    return {
      replayed: false,
      statusCode: outcome.statusCode,
      data: outcome.data,
    };
  } catch (err: unknown) {
    // Handle concurrent unique constraint collision on (userId, operation, key)
    const prismaErr = err as { code?: string };
    if (prismaErr?.code === "P2002") {
      const winner = await prisma.idempotencyRecord.findUnique({
        where: { userId_operation_key: { userId, operation, key } },
      });
      if (winner) {
        if (winner.requestHash !== requestHash) {
          throw new AppError(
            "Idempotency key already used with a different request payload",
            409,
            "IDEMPOTENCY_CONFLICT",
          );
        }
        if (winner.status === "COMPLETED") {
          return {
            replayed: true,
            statusCode: winner.responseStatus ?? 200,
            data: winner.responseBody as T,
          };
        }
        throw new AppError(
          "A request with this Idempotency-Key is already in progress",
          409,
          "IDEMPOTENCY_IN_PROGRESS",
        );
      }
    }
    throw err;
  } finally {
    if (redisLock) {
      await releaseDistributedLock(lockKey, redisLock);
    }
  }
}

export async function cleanupExpiredIdempotencyRecords(): Promise<number> {
  const result = await prisma.idempotencyRecord.deleteMany({
    where: { expiresAt: { lte: new Date() } },
  });
  return result.count;
}
