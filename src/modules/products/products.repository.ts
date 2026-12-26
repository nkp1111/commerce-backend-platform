import { prisma } from "../../database/prisma-client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { ListProductsQuery } from "./products.schema.js";

export const productInclude = {
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
} satisfies Prisma.ProductInclude;

export const productsRepository = {
  findById(id: string) {
    return prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: productInclude,
    });
  },

  findBySku(sku: string) {
    return prisma.product.findUnique({
      where: { sku },
    });
  },

  findBySlug(slug: string) {
    return prisma.product.findUnique({
      where: { slug },
    });
  },

  create(data: Prisma.ProductUncheckedCreateInput) {
    return prisma.product.create({
      data,
      include: productInclude,
    });
  },

  update(id: string, data: Prisma.ProductUncheckedUpdateInput) {
    return prisma.product.update({
      where: { id },
      data,
      include: productInclude,
    });
  },

  softDelete(id: string) {
    return prisma.product.update({
      where: { id },
      data: { deletedAt: new Date(), status: "ARCHIVED" },
      include: productInclude,
    });
  },

  async list(query: ListProductsQuery, includeNonActive = false) {
    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
    };

    if (query.status) {
      where.status = query.status;
    } else if (!includeNonActive) {
      where.status = "ACTIVE";
    }

    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {};
      if (query.minPrice !== undefined) where.price.gte = query.minPrice;
      if (query.maxPrice !== undefined) where.price.lte = query.maxPrice;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { description: { contains: query.search, mode: "insensitive" } },
        { sku: { contains: query.search, mode: "insensitive" } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: { [query.sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      prisma.product.count({ where }),
    ]);

    return { items, total };
  },
};
