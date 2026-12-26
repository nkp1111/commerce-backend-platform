import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import type { UserRoleType } from "../../common/types/index.js";
import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
} from "./token.service.js";
import { createRefreshTokenInDB } from "./auth.repository.js";
import type { SessionMeta } from "./auth.interface.js";

export function getRefreshTokenExpiresAt(): Date {
  return new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
}

export async function issueTokens(
  user: { id: string; role: UserRoleType },
  meta?: SessionMeta,
  familyId: string = randomUUID(),
) {
  const accessToken = createAccessToken({ id: user.id, role: user.role });
  const refreshToken = createRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = getRefreshTokenExpiresAt();

  await createRefreshTokenInDB(tokenHash, familyId, user, expiresAt, meta);

  return { accessToken, refreshToken, expiresAt };
}
