import { AppError } from "../../common/errors/app-error.js";
import { DEFAULT_TTL, REDIS_KEYS } from "../../common/constants/index.js";
import { buildPaginationMeta } from "../../common/utils/response.js";
import { prisma } from "../../database/prisma-client.js";
import { cacheDel, cacheGetOrSet } from "../../redis/redis.js";
import { hashPassword, verifyPassword } from "../auth/password.service.js";
import { usersRepository } from "./users.repository.js";
import type {
  ChangePasswordInput,
  ListUsersQuery,
  UpdateProfileInput,
} from "./users.schema.js";

function profileCacheKey(userId: string) {
  return `${REDIS_KEYS.userProfilePrefix}${userId}`;
}

export const usersService = {
  async getUser(id: string) {
    const user = await cacheGetOrSet(
      profileCacheKey(id),
      DEFAULT_TTL.userProfileSeconds,
      () => usersRepository.findById(id),
      { negativeTtlSeconds: DEFAULT_TTL.negativeCacheSeconds },
    );

    if (!user) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    return user;
  },

  async updateProfile(id: string, input: UpdateProfileInput) {
    const existing = await usersRepository.findById(id);
    if (!existing) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    const updated = await usersRepository.updateProfile(id, {
      name: input.name.trim(),
    });
    await cacheDel(profileCacheKey(id));
    return updated;
  },

  async changePassword(id: string, input: ChangePasswordInput) {
    const user = await usersRepository.findByIdWithPassword(id);
    if (!user) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    const isValid = await verifyPassword(
      user.passwordHash,
      input.currentPassword,
    );
    if (!isValid) {
      throw new AppError(
        "Current password is incorrect",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    if (input.currentPassword === input.newPassword) {
      throw new AppError(
        "New password must differ from current password",
        400,
        "BAD_REQUEST",
      );
    }

    const newHash = await hashPassword(input.newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { passwordHash: newHash },
      });
      // Revoke all refresh sessions on password change
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });

    await cacheDel(profileCacheKey(id));
    return { message: "Password updated successfully. Please sign in again." };
  },

  async deactivateUser(id: string) {
    const existing = await usersRepository.findById(id);
    if (!existing) {
      throw new AppError("User not found", 404, "NOT_FOUND");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: { isActive: false, deactivatedAt: new Date() },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          deactivatedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return user;
    });

    await cacheDel(profileCacheKey(id));
    return updated;
  },

  async listUsers(query: ListUsersQuery) {
    const { items, total } = await usersRepository.list(query);
    return {
      items,
      pagination: buildPaginationMeta(query.page, query.limit, total),
    };
  },
};
