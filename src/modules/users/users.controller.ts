import type { Request, Response } from "express";
import { sendSuccess } from "../../common/utils/response.js";
import { assertOwnerOrAdmin } from "../../middleware/authorization.middleware.js";
import { usersService } from "./users.service.js";
import type { ListUsersQuery } from "./users.schema.js";

export const usersController = {
  async getMe(req: Request, res: Response) {
    const user = await usersService.getUser(req.user!.id);
    return sendSuccess(res, user, { message: "Profile retrieved" });
  },

  async updateMe(req: Request, res: Response) {
    const user = await usersService.updateProfile(req.user!.id, req.body);
    return sendSuccess(res, user, { message: "Profile updated" });
  },

  async changePassword(req: Request, res: Response) {
    const result = await usersService.changePassword(req.user!.id, req.body);
    return sendSuccess(res, result, { message: result.message });
  },

  async deactivateMe(req: Request, res: Response) {
    const user = await usersService.deactivateUser(req.user!.id);
    return sendSuccess(res, user, { message: "Account deactivated" });
  },

  async getUser(req: Request, res: Response) {
    const targetId = req.params.id as string;
    assertOwnerOrAdmin(req.user!, targetId);
    const user = await usersService.getUser(targetId);
    return sendSuccess(res, user, { message: "User retrieved" });
  },

  async listUsers(_req: Request, res: Response) {
    const query = res.locals.query as ListUsersQuery;
    const result = await usersService.listUsers(query);
    return sendSuccess(res, result.items, {
      message: "Users retrieved",
      meta: { pagination: result.pagination },
    });
  },

  async deactivateUser(req: Request, res: Response) {
    const user = await usersService.deactivateUser(req.params.id as string);
    return sendSuccess(res, user, { message: "User deactivated" });
  },
};
