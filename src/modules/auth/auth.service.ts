import { randomUUID } from "node:crypto";
import { AppError } from "../../common/errors/app-error.js";
import { EVENT_TYPES } from "../../common/constants/index.js";
import { prisma } from "../../database/prisma-client.js";
import { usersRepository } from "../users/users.repository.js";
import { hashPassword, verifyPassword } from "./password.service.js";
import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
} from "./token.service.js";
import { authRepository } from "./auth.repository.js";
import type {
  LoginInput,
  RegisterInput,
  SessionMeta,
} from "./auth.interface.js";
import { getRefreshTokenExpiresAt, issueTokens } from "./auth.helper.js";

// Dummy Argon2id hash generated lazily to mitigate timing-based user enumeration
let dummyHashPromise: Promise<string> | null = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword("dummy-password-for-timing-equalization");
  }
  return dummyHashPromise;
}

export const authService = {
  async register(input: RegisterInput) {
    const email = input.email.trim().toLowerCase();
    const existingUser = await usersRepository.findByEmail(email);

    if (existingUser) {
      throw new AppError("Email is already registered", 409, "CONFLICT");
    }

    const passwordHash = await hashPassword(input.password);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: input.name.trim(),
          email,
          passwordHash,
          role: "CUSTOMER",
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: "User",
          aggregateId: created.id,
          eventType: EVENT_TYPES.USER_REGISTERED,
          payload: {
            userId: created.id,
            email: created.email,
            name: created.name,
          },
        },
      });

      return created;
    });

    const tokens = await issueTokens(
      { id: user.id, role: user.role },
      { ipAddress: input.ipAddress, userAgent: input.userAgent },
    );

    return { user, ...tokens };
  },

  async login(input: LoginInput) {
    const email = input.email.trim().toLowerCase();
    const user = await usersRepository.findByEmail(email);

    if (!user) {
      await verifyPassword(await getDummyHash(), input.password);
      throw new AppError(
        "Invalid email or password",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    const isPasswordValid = await verifyPassword(
      user.passwordHash,
      input.password,
    );

    if (!isPasswordValid || !user.isActive) {
      throw new AppError(
        "Invalid email or password",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    const tokens = await issueTokens(
      { id: user.id, role: user.role },
      { ipAddress: input.ipAddress, userAgent: input.userAgent },
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        isActive: user.isActive,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      ...tokens,
    };
  },

  async refresh(refreshToken: string | undefined, meta?: SessionMeta) {
    if (!refreshToken) {
      throw new AppError(
        "Refresh token is required",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const storedToken = await authRepository.findRefreshTokenByHash(tokenHash);

    if (!storedToken) {
      throw new AppError("Invalid refresh token", 401, "AUTHENTICATION_ERROR");
    }

    const now = new Date();

    if (storedToken.revokedAt) {
      // Reuse of a rotated/revoked token compromises the entire family
      await authRepository.revokeFamily(storedToken.familyId, now);
      throw new AppError(
        "Refresh token reuse detected. All sessions in this family were revoked.",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    if (storedToken.expiresAt <= now) {
      await authRepository.revokeTokenById(storedToken.id, now);
      throw new AppError("Refresh token expired", 401, "AUTHENTICATION_ERROR");
    }

    if (!storedToken.user.isActive) {
      await authRepository.revokeAllForUser(storedToken.userId, now);
      throw new AppError("Account is deactivated", 401, "AUTHENTICATION_ERROR");
    }

    const newRefreshToken = createRefreshToken();
    const newTokenHash = hashRefreshToken(newRefreshToken);
    const newTokenId = randomUUID();
    const expiresAt = getRefreshTokenExpiresAt();

    const rotated = await prisma.$transaction(async (tx) => {
      // Conditional atomic update guarantees only ONE concurrent refresh request wins
      const revoked = await tx.refreshToken.updateMany({
        where: { id: storedToken.id, revokedAt: null },
        data: {
          revokedAt: now,
          replacedById: newTokenId,
        },
      });

      if (revoked.count === 0) {
        return false;
      }

      await tx.refreshToken.create({
        data: {
          id: newTokenId,
          tokenHash: newTokenHash,
          familyId: storedToken.familyId,
          userId: storedToken.userId,
          expiresAt,
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        },
      });

      return true;
    });

    if (!rotated) {
      await authRepository.revokeFamily(storedToken.familyId, now);
      throw new AppError(
        "Refresh token reuse detected. All sessions in this family were revoked.",
        401,
        "AUTHENTICATION_ERROR",
      );
    }

    const accessToken = createAccessToken({
      id: storedToken.user.id,
      role: storedToken.user.role,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresAt,
      user: {
        id: storedToken.user.id,
        email: storedToken.user.email,
        name: storedToken.user.name,
        role: storedToken.user.role,
        isActive: storedToken.user.isActive,
        createdAt: storedToken.user.createdAt,
      },
    };
  },

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) {
      return { message: "Logged out successfully" };
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { familyId: true },
    });

    if (storedToken) {
      await authRepository.revokeFamily(storedToken.familyId, new Date());
    }

    return { message: "Logged out successfully" };
  },

  async logoutAll(userId: string) {
    await authRepository.revokeAllForUser(userId, new Date());
    return { message: "Logged out from all sessions" };
  },
};
