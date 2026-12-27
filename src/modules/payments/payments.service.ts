import { AppError } from "../../common/errors/app-error.js";
import { EVENT_TYPES } from "../../common/constants/index.js";
import { executeIdempotent } from "../../common/utils/idempotency.js";
import { prisma } from "../../database/prisma-client.js";
import { assertOwnerOrAdmin } from "../../middleware/authorization.middleware.js";
import type { UserRoleType } from "../../common/types/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { formatMoney } from "../../common/utils/money.js";
import { MockPaymentProvider } from "./mock-payment.provider.js";
import type { PaymentProvider } from "./payment-provider.interface.js";
import type {
  InitiatePaymentInput,
  PaymentWebhookInput,
} from "./payments.schema.js";

const defaultProvider: PaymentProvider = new MockPaymentProvider();

function serializePayment(p: {
  id: string;
  orderId: string;
  userId: string;
  provider: string;
  providerPaymentId: string | null;
  status: string;
  amount: { toString(): string };
  currency: string;
  failureReason: string | null;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...p,
    amount: formatMoney(p.amount),
  };
}

export const paymentsService = {
  provider: defaultProvider,

  async initiatePayment(
    userId: string,
    idempotencyKey: string,
    input: InitiatePaymentInput,
  ) {
    return executeIdempotent({
      userId,
      operation: "INITIATE_PAYMENT",
      key: idempotencyKey,
      payload: input,
      execute: async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: input.orderId },
        });

        if (!order) {
          throw new AppError("Order not found", 404, "NOT_FOUND");
        }

        if (order.userId !== userId) {
          throw new AppError(
            "You do not have permission to pay for this order",
            403,
            "AUTHORIZATION_ERROR",
          );
        }

        if (order.status !== "PENDING") {
          throw new AppError(
            `Cannot initiate payment for order in status ${order.status}`,
            409,
            "INVALID_STATE_TRANSITION",
          );
        }

        const providerResult =
          await paymentsService.provider.createPaymentIntent({
            orderId: order.id,
            amount: formatMoney(order.totalAmount),
            currency: order.currency,
            idempotencyKey,
          });

        const payment = await tx.payment.create({
          data: {
            orderId: order.id,
            userId,
            provider: providerResult.provider,
            providerPaymentId: providerResult.providerPaymentId,
            status: providerResult.status,
            amount: order.totalAmount,
            currency: order.currency,
            idempotencyKey,
            metadata: providerResult.clientActionData
              ? (providerResult.clientActionData as Prisma.InputJsonValue)
              : undefined,
          },
        });

        return {
          statusCode: 201,
          resourceId: payment.id,
          data: serializePayment(payment),
        };
      },
    });
  },

  async getPaymentById(
    paymentId: string,
    actor: { id: string; role: UserRoleType },
  ) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!payment) {
      throw new AppError("Payment not found", 404, "NOT_FOUND");
    }
    assertOwnerOrAdmin(actor, payment.userId);
    return serializePayment(payment);
  },

  async handleWebhook(
    rawBody: Buffer,
    signatureHeader: string,
    event: PaymentWebhookInput,
  ) {
    const isValid = paymentsService.provider.verifyWebhookSignature(
      rawBody,
      signatureHeader,
    );
    if (!isValid) {
      throw new AppError(
        "Invalid webhook signature",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    const consumer = "payment-webhook";

    // Idempotent webhook processing backed by processed_messages unique constraint
    try {
      return await prisma.$transaction(async (tx) => {
        const existing = await tx.processedMessage.findUnique({
          where: { messageId_consumer: { messageId: event.eventId, consumer } },
        });

        if (existing) {
          return { duplicate: true, eventId: event.eventId };
        }

        const payment = await tx.payment.findUnique({
          where: { providerPaymentId: event.providerPaymentId },
          include: { order: true },
        });

        if (!payment) {
          throw new AppError("Payment not found for webhook", 404, "NOT_FOUND");
        }

        await tx.processedMessage.create({
          data: {
            messageId: event.eventId,
            consumer,
            eventType: event.eventType,
          },
        });

        if (event.eventType === "payment.succeeded") {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: "SUCCEEDED", failureReason: null },
          });

          // Conditional update avoids overwriting a concurrent cancellation
          await tx.order.updateMany({
            where: { id: payment.orderId, status: "PENDING" },
            data: { status: "CONFIRMED" },
          });

          await tx.outboxEvent.create({
            data: {
              aggregateType: "Payment",
              aggregateId: payment.id,
              eventType: EVENT_TYPES.PAYMENT_SUCCEEDED,
              payload: {
                paymentId: payment.id,
                orderId: payment.orderId,
                orderNumber: payment.order.orderNumber,
                userId: payment.userId,
                amount: formatMoney(payment.amount),
                currency: payment.currency,
              },
            },
          });
        } else if (event.eventType === "payment.failed") {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: "FAILED",
              failureReason: event.failureReason ?? "Payment declined",
            },
          });

          await tx.order.updateMany({
            where: { id: payment.orderId, status: "PENDING" },
            data: { status: "FAILED" },
          });

          await tx.outboxEvent.create({
            data: {
              aggregateType: "Payment",
              aggregateId: payment.id,
              eventType: EVENT_TYPES.PAYMENT_FAILED,
              payload: {
                paymentId: payment.id,
                orderId: payment.orderId,
                orderNumber: payment.order.orderNumber,
                userId: payment.userId,
                reason: event.failureReason ?? "Payment declined",
              },
            },
          });
        } else if (event.eventType === "payment.cancelled") {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: "CANCELLED" },
          });
        } else if (event.eventType === "payment.refunded") {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: "REFUNDED" },
          });
        }

        return {
          duplicate: false,
          eventId: event.eventId,
          paymentId: payment.id,
        };
      });
    } catch (err: unknown) {
      // Handle concurrent duplicate webhook deliveries racing on processed_messages
      const prismaErr = err as { code?: string };
      if (prismaErr?.code === "P2002") {
        return { duplicate: true, eventId: event.eventId };
      }
      throw err;
    }
  },
};
