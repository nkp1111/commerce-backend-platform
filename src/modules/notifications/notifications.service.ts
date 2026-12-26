import { prisma } from "../../database/prisma-client.js";
import { EVENT_TYPES } from "../../common/constants/index.js";
import type {
  NotificationType,
  Prisma,
} from "../../generated/prisma/client.js";
import { defaultEmailAdapter, type EmailAdapter } from "./email.adapter.js";
import { buildPaginationMeta } from "../../common/utils/response.js";

export interface NotificationEventEnvelope {
  eventId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

function mapEventToEmail(
  event: NotificationEventEnvelope,
  user: { name: string; email: string },
): { type: NotificationType; subject: string; body: string } | null {
  switch (event.eventType) {
    case EVENT_TYPES.USER_REGISTERED:
      return {
        type: "WELCOME",
        subject: "Welcome to Commerce Platform!",
        body: `Hi ${user.name}, welcome aboard! Your account is ready.`,
      };
    case EVENT_TYPES.ORDER_CREATED:
      return {
        type: "ORDER_CONFIRMED",
        subject: `Order received: ${String(event.payload.orderNumber ?? event.payload.orderId)}`,
        body: `Hi ${user.name}, we received your order totaling ${String(event.payload.totalAmount ?? "")} ${String(event.payload.currency ?? "USD")}.`,
      };
    case EVENT_TYPES.ORDER_CONFIRMED:
      return {
        type: "ORDER_CONFIRMED",
        subject: `Order confirmed: ${String(event.payload.orderNumber ?? event.payload.orderId)}`,
        body: `Hi ${user.name}, your order has been confirmed and is being prepared.`,
      };
    case EVENT_TYPES.PAYMENT_SUCCEEDED:
      return {
        type: "PAYMENT_SUCCEEDED",
        subject: `Payment succeeded for order ${String(event.payload.orderNumber ?? event.payload.orderId)}`,
        body: `Hi ${user.name}, your payment of ${String(event.payload.amount ?? "")} ${String(event.payload.currency ?? "USD")} succeeded.`,
      };
    case EVENT_TYPES.PAYMENT_FAILED:
      return {
        type: "PAYMENT_FAILED",
        subject: `Payment failed for order ${String(event.payload.orderNumber ?? event.payload.orderId)}`,
        body: `Hi ${user.name}, your payment could not be completed: ${String(event.payload.reason ?? "Please try again")}.`,
      };
    case EVENT_TYPES.ORDER_SHIPPED:
      return {
        type: "ORDER_SHIPPED",
        subject: `Order shipped: ${String(event.payload.orderNumber ?? event.payload.orderId)}`,
        body: `Hi ${user.name}, great news — your order is on the way!`,
      };
    case EVENT_TYPES.ORDER_CANCELLED:
      return {
        type: "ORDER_CANCELLED",
        subject: `Order cancelled: ${String(event.payload.orderNumber ?? event.payload.orderId)}`,
        body: `Hi ${user.name}, your order has been cancelled and stock has been released.`,
      };
    default:
      return null;
  }
}

export const notificationsService = {
  emailAdapter: defaultEmailAdapter as EmailAdapter,

  async listForUser(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where: { userId } }),
    ]);

    return {
      items,
      pagination: buildPaginationMeta(page, limit, total),
    };
  },

  async processEvent(event: NotificationEventEnvelope) {
    const userId = event.payload.userId;
    if (typeof userId !== "string") {
      return { skipped: true, reason: "Missing userId in payload" };
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true },
    });

    if (!user) {
      return { skipped: true, reason: "User not found" };
    }

    const emailContent = mapEventToEmail(event, user);
    if (!emailContent) {
      return {
        skipped: true,
        reason: `Unsupported event type: ${event.eventType}`,
      };
    }

    // Create durable notification record idempotently using unique eventId
    const notification = await prisma.notification.upsert({
      where: { eventId: event.eventId },
      update: {},
      create: {
        userId: user.id,
        type: emailContent.type,
        channel: "EMAIL",
        recipient: user.email,
        subject: emailContent.subject,
        body: emailContent.body,
        status: "PENDING",
        eventId: event.eventId,
        metadata: event.payload as Prisma.InputJsonValue,
      },
    });

    if (notification.status === "SENT") {
      return {
        skipped: true,
        reason: "Already sent",
        notificationId: notification.id,
      };
    }

    try {
      await notificationsService.emailAdapter.send({
        to: user.email,
        subject: emailContent.subject,
        body: emailContent.body,
      });

      const updated = await prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: "SENT",
          attempts: { increment: 1 },
          sentAt: new Date(),
          lastError: null,
        },
      });

      return { skipped: false, notification: updated };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await prisma.notification.update({
        where: { id: notification.id },
        data: {
          status: "FAILED",
          attempts: { increment: 1 },
          lastError: errorMessage,
        },
      });
      throw err;
    }
  },
};
