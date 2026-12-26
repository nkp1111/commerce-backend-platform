import { prisma } from "../../database/prisma-client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { ListOrdersQuery } from "./orders.schema.js";

export const orderInclude = {
  items: true,
  payments: {
    select: {
      id: true,
      provider: true,
      providerPaymentId: true,
      status: true,
      amount: true,
      currency: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: "desc" as const },
  },
} satisfies Prisma.OrderInclude;

export const ordersRepository = {
  findById(id: string) {
    return prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
  },

  async list(query: ListOrdersQuery, userIdFilter?: string) {
    const where: Prisma.OrderWhereInput = {};
    if (userIdFilter) {
      where.userId = userIdFilter;
    } else if (query.userId) {
      where.userId = query.userId;
    }
    if (query.status) {
      where.status = query.status;
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: orderInclude,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      prisma.order.count({ where }),
    ]);

    return { items, total };
  },
};
