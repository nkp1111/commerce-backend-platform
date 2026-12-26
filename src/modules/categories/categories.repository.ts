import { prisma } from "../../database/prisma-client.js";

export const categoriesRepository = {
  findAll() {
    return prisma.category.findMany({
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
      },
      orderBy: { name: "asc" },
    });
  },

  findById(id: string) {
    return prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
      },
    });
  },

  findBySlug(slug: string) {
    return prisma.category.findUnique({
      where: { slug },
    });
  },

  create(data: {
    name: string;
    slug: string;
    description?: string;
    parentId?: string | null;
  }) {
    return prisma.category.create({ data });
  },

  update(
    id: string,
    data: {
      name?: string;
      slug?: string;
      description?: string;
      parentId?: string | null;
    },
  ) {
    return prisma.category.update({
      where: { id },
      data,
    });
  },

  countProducts(categoryId: string) {
    return prisma.product.count({
      where: { categoryId, deletedAt: null },
    });
  },

  countAllProducts(categoryId: string) {
    return prisma.product.count({
      where: { categoryId },
    });
  },

  countChildren(categoryId: string) {
    return prisma.category.count({
      where: { parentId: categoryId },
    });
  },

  delete(id: string) {
    return prisma.category.delete({ where: { id } });
  },
};
