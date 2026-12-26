import type { Request, Response, NextFunction } from "express";
import type { UserRoleType } from "../common/types/index.js";
import { AppError } from "../common/errors/app-error.js";
import { sendError } from "../common/utils/response.js";

export function authorize(...allowedRoles: UserRoleType[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(
        res,
        401,
        "AUTHENTICATION_ERROR",
        "Authentication required",
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        403,
        "AUTHORIZATION_ERROR",
        "You do not have permission to perform this action",
      );
    }

    return next();
  };
}

export function assertOwnerOrAdmin(
  actor: { id: string; role: UserRoleType },
  ownerId: string,
): void {
  if (actor.role !== "ADMIN" && actor.id !== ownerId) {
    throw new AppError(
      "You do not have permission to access this resource",
      403,
      "AUTHORIZATION_ERROR",
    );
  }
}
