import { prisma } from "../../database/prisma-client.js";
import type { SessionMeta } from "./auth.interface.js";

export const authRepository = {
  createRefreshToken(data: {
    id?: string;
    tokenHash: string;
    familyId: string;
    userId: string;
    expiresAt: Date;
    meta?: SessionMeta;
  }) {
    return prisma.refreshToken.create({
      data: {
        id: data.id,
        tokenHash: data.tokenHash,
        familyId: data.familyId,
        userId: data.userId,
        expiresAt: data.expiresAt,
        ipAddress: data.meta?.ipAddress,
        userAgent: data.meta?.userAgent,
      },
    });
  },

  findRefreshTokenByHash(tokenHash: string) {
    return prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });
  },

  revokeFamily(familyId: string, revokedAt: Date) {
    return prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt },
    });
  },

  revokeAllForUser(userId: string, revokedAt: Date) {
    return prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt },
    });
  },

  revokeTokenById(id: string, revokedAt: Date) {
    return prisma.refreshToken.update({
      where: { id },
      data: { revokedAt },
    });
  },
};

export const createRefreshTokenInDB = async (
  tokenHash: string,
  familyId: string,
  user: { id: string },
  expiresAt: Date,
  meta?: SessionMeta,
) => {
  await authRepository.createRefreshToken({
    tokenHash,
    familyId,
    userId: user.id,
    expiresAt,
    meta,
  });
};
