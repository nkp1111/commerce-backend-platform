import type { Request, Response } from "express";
import { sendSuccess } from "../../common/utils/response.js";
import { notificationsService } from "./notifications.service.js";
import type { PaginationQuery } from "../../common/utils/pagination.js";

export const notificationsController = {
  async listMine(req: Request, res: Response) {
    const query = res.locals.query as PaginationQuery;
    const result = await notificationsService.listForUser(
      req.user!.id,
      query.page,
      query.limit,
    );
    return sendSuccess(res, result.items, {
      message: "Notifications retrieved",
      meta: { pagination: result.pagination },
    });
  },
};
