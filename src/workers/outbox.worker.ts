import { prisma } from "../database/prisma-client.js";
import { logger } from "../config/logger.js";
import { metrics } from "../config/metrics.js";
import { env } from "../config/env.js";
import {
  publishToOrderEventsQueue,
  type SqsEventMessage,
} from "./sqs.client.js";

const MAX_OUTBOX_ATTEMPTS = 5;

function computeBackoffMs(attempt: number): number {
  const base = 1000 * Math.pow(2, Math.min(attempt, 6));
  const jitter = Math.floor(Math.random() * 500);
  return base + jitter;
}

export type OutboxPublisherFn = (
  message: SqsEventMessage,
) => Promise<string | undefined>;

/**
 * Processes a single batch of pending outbox events.
 * Uses dependency injection for the publisher so tests can verify retry,
 * backoff, and failure handling deterministically without mocking modules.
 */
export async function processOutboxBatch(
  publisher: OutboxPublisherFn = publishToOrderEventsQueue,
  batchSize: number = env.OUTBOX_BATCH_SIZE,
): Promise<{ published: number; failed: number }> {
  const now = new Date();
  const events = await prisma.outboxEvent.findMany({
    where: {
      status: "PENDING",
      nextAttemptAt: { lte: now },
    },
    orderBy: { createdAt: "asc" },
    take: batchSize,
  });

  let published = 0;
  let failed = 0;

  for (const event of events) {
    try {
      const sqsMessageId = await publisher({
        eventId: event.id,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        eventType: event.eventType,
        payload: event.payload as Record<string, unknown>,
        occurredAt: event.createdAt.toISOString(),
      });

      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: "PUBLISHED",
          publishedAt: new Date(),
          sqsMessageId: sqsMessageId ?? null,
          attempts: { increment: 1 },
          lastError: null,
        },
      });

      published += 1;
      metrics.queuePublished += 1;
    } catch (err) {
      failed += 1;
      metrics.queueProcessingFailures += 1;

      const nextAttempts = event.attempts + 1;
      const exhausted = nextAttempts >= MAX_OUTBOX_ATTEMPTS;
      const errorMessage = err instanceof Error ? err.message : String(err);

      await prisma.outboxEvent.update({
        where: { id: event.id },
        data: {
          status: exhausted ? "FAILED" : "PENDING",
          attempts: nextAttempts,
          lastError: errorMessage.slice(0, 1000),
          nextAttemptAt: exhausted
            ? event.nextAttemptAt
            : new Date(Date.now() + computeBackoffMs(nextAttempts)),
        },
      });

      logger.error(
        {
          eventId: event.id,
          eventType: event.eventType,
          attempts: nextAttempts,
          exhausted,
          err: errorMessage,
        },
        exhausted
          ? "Outbox event permanently failed after max attempts"
          : "Outbox event publish failed; scheduled retry",
      );
    }
  }

  return { published, failed };
}

export class OutboxRelayWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  start(): void {
    if (this.running) return;
    this.running = true;
    logger.info(
      {
        pollIntervalMs: env.OUTBOX_POLL_INTERVAL_MS,
        batchSize: env.OUTBOX_BATCH_SIZE,
      },
      "Outbox relay worker started",
    );
    this.scheduleNext();
  }

  private scheduleNext(): void {
    if (!this.running) return;
    this.timer = setTimeout(async () => {
      try {
        await processOutboxBatch();
      } catch (err) {
        logger.error({ err }, "Outbox relay tick failed");
      } finally {
        this.scheduleNext();
      }
    }, env.OUTBOX_POLL_INTERVAL_MS);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    logger.info("Outbox relay worker stopped");
  }
}
