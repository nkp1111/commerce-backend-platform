import { prisma } from "../database/prisma-client.js";
import { logger } from "../config/logger.js";
import { metrics } from "../config/metrics.js";
import { notificationsService } from "../modules/notifications/notifications.service.js";
import {
  deleteOrderEventMessage,
  receiveOrderEvents,
  type SqsEventMessage,
} from "./sqs.client.js";

const CONSUMER_NAME = "notification-worker";

/**
 * Processes a single SQS event idempotently.
 * Safe for at-least-once delivery: records (messageId, consumer) in PostgreSQL
 * processed_messages so duplicate deliveries are silently acknowledged.
 */
export async function handleOrderEventMessage(
  message: SqsEventMessage,
): Promise<{ duplicate: boolean; skipped?: boolean }> {
  const existing = await prisma.processedMessage.findUnique({
    where: {
      messageId_consumer: {
        messageId: message.eventId,
        consumer: CONSUMER_NAME,
      },
    },
  });

  if (existing) {
    logger.info(
      { eventId: message.eventId, eventType: message.eventType },
      "Skipping already-processed SQS event",
    );
    return { duplicate: true };
  }

  const result = await notificationsService.processEvent({
    eventId: message.eventId,
    eventType: message.eventType,
    payload: message.payload,
  });

  try {
    await prisma.processedMessage.create({
      data: {
        messageId: message.eventId,
        consumer: CONSUMER_NAME,
        eventType: message.eventType,
      },
    });
  } catch (err: unknown) {
    // Handle concurrent duplicate delivery winning the insert race
    const prismaErr = err as { code?: string };
    if (prismaErr?.code === "P2002") {
      return { duplicate: true };
    }
    throw err;
  }

  return { duplicate: false, skipped: result.skipped };
}

export class NotificationConsumerWorker {
  private running = false;
  private loopPromise: Promise<void> | null = null;

  start(): void {
    if (this.running) return;
    this.running = true;
    logger.info("SQS notification consumer worker started");
    this.loopPromise = this.pollLoop();
  }

  private async pollLoop(): Promise<void> {
    while (this.running) {
      try {
        const messages = await receiveOrderEvents();

        for (const msg of messages) {
          if (!msg.Body || !msg.ReceiptHandle) continue;

          try {
            const parsed = JSON.parse(msg.Body) as SqsEventMessage;
            await handleOrderEventMessage(parsed);
            await deleteOrderEventMessage(msg.ReceiptHandle);
          } catch (err) {
            metrics.queueProcessingFailures += 1;
            logger.error(
              { err, sqsMessageId: msg.MessageId },
              "Failed processing SQS message; leaving visible timeout to expire for retry/DLQ",
            );
            // Intentionally DO NOT delete the message so SQS retries it
            // and routes it to the DLQ after maxReceiveCount is exceeded.
          }
        }
      } catch (err) {
        logger.error({ err }, "SQS receive loop error");
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.loopPromise) {
      await this.loopPromise;
      this.loopPromise = null;
    }
    logger.info("SQS notification consumer worker stopped");
  }
}
