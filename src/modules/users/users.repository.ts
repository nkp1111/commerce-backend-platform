import { prisma } from "../../database/prisma-client.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type { ListUsersQuery } from "./users.schema.js";

export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  deactivatedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export const usersRepository = {
  findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
    });
  },

  findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
  },

  findByIdWithPassword(id: string) {
    return prisma.user.findUnique({
      where: { id },
    });
  },

  create(data: { email: string; passwordHash: string; name: string }) {
    return prisma.user.create({
      data,
      select: publicUserSelect,
    });
  },

  updateProfile(id: string, data: { name: string }) {
    return prisma.user.update({
      where: { id },
      data,
      select: publicUserSelect,
    });
  },

  updatePassword(id: string, passwordHash: string) {
    return prisma.user.update({
      where: { id },
      data: { passwordHash },
      select: publicUserSelect,
    });
  },

  deactivate(id: string) {
    return prisma.user.update({
      where: { id },
      data: { isActive: false, deactivatedAt: new Date() },
      select: publicUserSelect,
    });
  },

  async list(query: ListUsersQuery) {
    const where: Prisma.UserWhereInput = {};
    if (query.role) where.role = query.role;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: "insensitive" } },
        { email: { contains: query.search, mode: "insensitive" } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: publicUserSelect,
        orderBy: { [query.sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      prisma.user.count({ where }),
    ]);

    return { items, total };
  },
};
