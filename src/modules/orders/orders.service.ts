import { AppError } from "../../common/errors/app-error.js";
import {
  CUSTOMER_CANCELLABLE_ORDER_STATUSES,
  EVENT_TYPES,
  ORDER_TRANSITIONS,
} from "../../common/constants/index.js";
import {
  calculateOrderTotals,
  formatMoney,
  multiplyMoney,
} from "../../common/utils/money.js";
import { generateOrderNumber } from "../../common/utils/strings.js";
import { buildPaginationMeta } from "../../common/utils/response.js";
import { executeIdempotent } from "../../common/utils/idempotency.js";
import { prisma } from "../../database/prisma-client.js";
import { metrics } from "../../config/metrics.js";
import { publishDomainEvent } from "../../redis/redis.js";
import { assertOwnerOrAdmin } from "../../middleware/authorization.middleware.js";
import { invalidateProductCaches } from "../products/products.service.js";
import type { UserRoleType } from "../../common/types/index.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { orderInclude, ordersRepository } from "./orders.repository.js";
import type {
  CreateOrderInput,
  ListOrdersQuery,
  UpdateOrderStatusInput,
} from "./orders.schema.js";

export function isValidOrderTransition(from: string, to: string): boolean {
  const allowed = ORDER_TRANSITIONS[from];
  return Array.isArray(allowed) && allowed.includes(to);
}

function serializeOrder(
  order: NonNullable<Awaited<ReturnType<typeof ordersRepository.findById>>>,
) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    userId: order.userId,
    status: order.status,
    subtotalAmount: formatMoney(order.subtotalAmount),
    taxAmount: formatMoney(order.taxAmount),
    totalAmount: formatMoney(order.totalAmount),
    currency: order.currency,
    shippingAddress: order.shippingAddress,
    notes: order.notes,
    cancelledAt: order.cancelledAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      productSku: item.productSku,
      quantity: item.quantity,
      unitPrice: formatMoney(item.unitPrice),
      lineTotal: formatMoney(item.lineTotal),
    })),
    payments: order.payments.map((p) => ({
      ...p,
      amount: formatMoney(p.amount),
    })),
  };
}

export type SerializedOrder = ReturnType<typeof serializeOrder>;

export const ordersService = {
  async createOrderFromCart(
    userId: string,
    idempotencyKey: string,
    input: CreateOrderInput,
  ) {
    const affectedProductIds: string[] = [];

    try {
      const result = await executeIdempotent<SerializedOrder>({
        userId,
        operation: "CREATE_ORDER",
        key: idempotencyKey,
        payload: input,
        execute: async (tx) => {
          const cart = await tx.cart.findUnique({
            where: { userId },
            include: {
              items: {
                include: { product: true },
                orderBy: { productId: "asc" }, // deterministic lock order prevents deadlocks
              },
            },
          });

          if (!cart || cart.items.length === 0) {
            throw new AppError(
              "Cannot create order from an empty cart",
              400,
              "BAD_REQUEST",
            );
          }

          const orderItemsData: Array<{
            productId: string;
            productName: string;
            productSku: string;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
          }> = [];

          for (const item of cart.items) {
            // Conditional atomic decrement prevents overselling under concurrency
            const updated = await tx.product.updateMany({
              where: {
                id: item.productId,
                deletedAt: null,
                status: "ACTIVE",
                stock: { gte: item.quantity },
              },
              data: {
                stock: { decrement: item.quantity },
              },
            });

            if (updated.count === 0) {
              throw new AppError(
                `Product "${item.product.name}" is unavailable or has insufficient stock`,
                409,
                "INSUFFICIENT_STOCK",
                { productId: item.productId, requestedQuantity: item.quantity },
              );
            }

            affectedProductIds.push(item.productId);

            // Re-read authoritative product snapshot after the atomic decrement lock
            const freshProduct = await tx.product.findUniqueOrThrow({
              where: { id: item.productId },
              select: { name: true, sku: true, price: true },
            });

            const unitPrice = formatMoney(freshProduct.price);
            const lineTotal = multiplyMoney(unitPrice, item.quantity);

            orderItemsData.push({
              productId: item.productId,
              productName: freshProduct.name,
              productSku: freshProduct.sku,
              quantity: item.quantity,
              unitPrice,
              lineTotal,
            });
          }

          const totals = calculateOrderTotals(orderItemsData);
          const orderNumber = generateOrderNumber();

          const order = await tx.order.create({
            data: {
              orderNumber,
              userId,
              status: "PENDING",
              subtotalAmount: totals.subtotalAmount,
              taxAmount: totals.taxAmount,
              totalAmount: totals.totalAmount,
              currency: "USD",
              idempotencyKey,
              shippingAddress: input.shippingAddress
                ? (input.shippingAddress as Prisma.InputJsonValue)
                : undefined,
              notes: input.notes,
              items: {
                create: orderItemsData,
              },
            },
            include: orderInclude,
          });

          // Clear cart strictly inside the same transaction after successful order creation
          await tx.cartItem.deleteMany({
            where: { cartId: cart.id },
          });

          // Transactional outbox event for asynchronous SQS processing
          await tx.outboxEvent.create({
            data: {
              aggregateType: "Order",
              aggregateId: order.id,
              eventType: EVENT_TYPES.ORDER_CREATED,
              payload: {
                orderId: order.id,
                orderNumber: order.orderNumber,
                userId: order.userId,
                totalAmount: formatMoney(order.totalAmount),
                currency: order.currency,
                itemCount: order.items.length,
              },
            },
          });

          return {
            statusCode: 201,
            resourceId: order.id,
            data: serializeOrder(order),
          };
        },
        onCommitted: async (order) => {
          metrics.orderCreationSuccess += 1;
          await Promise.all(
            affectedProductIds.map((pid) => invalidateProductCaches(pid)),
          );
          await publishDomainEvent(EVENT_TYPES.ORDER_CREATED, {
            orderId: order.id,
            orderNumber: order.orderNumber,
            userId: order.userId,
          });
        },
      });

      return result;
    } catch (err) {
      metrics.orderCreationFailures += 1;
      throw err;
    }
  },

  async listOwnOrders(userId: string, query: ListOrdersQuery) {
    const { items, total } = await ordersRepository.list(query, userId);
    return {
      items: items.map(serializeOrder),
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async listAllOrders(query: ListOrdersQuery) {
    const { items, total } = await ordersRepository.list(query);
    return {
      items: items.map(serializeOrder),
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async getOrderById(
    orderId: string,
    actor: { id: string; role: UserRoleType },
  ) {
    const order = await ordersRepository.findById(orderId);
    if (!order) {
      throw new AppError("Order not found", 404, "NOT_FOUND");
    }
    assertOwnerOrAdmin(actor, order.userId);
    return serializeOrder(order);
  },

  async cancelOrder(
    orderId: string,
    actor: { id: string; role: UserRoleType },
  ) {
    const existing = await ordersRepository.findById(orderId);
    if (!existing) {
      throw new AppError("Order not found", 404, "NOT_FOUND");
    }
    assertOwnerOrAdmin(actor, existing.userId);

    if (
      actor.role !== "ADMIN" &&
      !(CUSTOMER_CANCELLABLE_ORDER_STATUSES as readonly string[]).includes(
        existing.status,
      )
    ) {
      throw new AppError(
        `Order in status ${existing.status} cannot be cancelled by customer`,
        409,
        "INVALID_STATE_TRANSITION",
      );
    }

    if (!isValidOrderTransition(existing.status, "CANCELLED")) {
      throw new AppError(
        `Invalid order transition from ${existing.status} to CANCELLED`,
        409,
        "INVALID_STATE_TRANSITION",
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Conditional status update prevents double-restocking on concurrent cancels
      const changed = await tx.order.updateMany({
        where: { id: orderId, status: existing.status },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });

      if (changed.count === 0) {
        throw new AppError(
          "Order status changed concurrently. Please refresh and retry.",
          409,
          "CONFLICT",
        );
      }

      // Restore stock atomically in deterministic product order
      const sortedItems = [...existing.items].sort((a, b) =>
        a.productId.localeCompare(b.productId),
      );
      for (const item of sortedItems) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        });
      }

      await tx.outboxEvent.create({
        data: {
          aggregateType: "Order",
          aggregateId: orderId,
          eventType: EVENT_TYPES.ORDER_CANCELLED,
          payload: {
            orderId,
            orderNumber: existing.orderNumber,
            userId: existing.userId,
          },
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: orderInclude,
      });
    });

    await Promise.all(
      existing.items.map((i) => invalidateProductCaches(i.productId)),
    );
    await publishDomainEvent(EVENT_TYPES.ORDER_CANCELLED, {
      orderId: updated.id,
      userId: updated.userId,
    });

    return serializeOrder(updated);
  },

  async updateOrderStatus(orderId: string, input: UpdateOrderStatusInput) {
    const existing = await ordersRepository.findById(orderId);
    if (!existing) {
      throw new AppError("Order not found", 404, "NOT_FOUND");
    }

    if (input.status === "CANCELLED") {
      return ordersService.cancelOrder(orderId, {
        id: existing.userId,
        role: "ADMIN",
      });
    }

    if (!isValidOrderTransition(existing.status, input.status)) {
      throw new AppError(
        `Invalid order state transition from ${existing.status} to ${input.status}`,
        409,
        "INVALID_STATE_TRANSITION",
        {
          from: existing.status,
          to: input.status,
          allowed: ORDER_TRANSITIONS[existing.status] ?? [],
        },
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id: orderId, status: existing.status },
        data: { status: input.status },
      });

      if (changed.count === 0) {
        throw new AppError(
          "Order status changed concurrently",
          409,
          "CONFLICT",
        );
      }

      if (input.status === "CONFIRMED" || input.status === "SHIPPED") {
        const eventType =
          input.status === "CONFIRMED"
            ? EVENT_TYPES.ORDER_CONFIRMED
            : EVENT_TYPES.ORDER_SHIPPED;

        await tx.outboxEvent.create({
          data: {
            aggregateType: "Order",
            aggregateId: orderId,
            eventType,
            payload: {
              orderId,
              orderNumber: existing.orderNumber,
              userId: existing.userId,
              status: input.status,
              reason: input.reason,
            },
          },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: orderInclude,
      });
    });

    return serializeOrder(updated);
  },
};
