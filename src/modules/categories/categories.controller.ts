import type { Request, Response } from "express";
import { sendSuccess } from "../../common/utils/response.js";
import { categoriesService } from "./categories.service.js";

export const categoriesController = {
  async list(_req: Request, res: Response) {
    const categories = await categoriesService.list();
    return sendSuccess(res, categories, { message: "Categories retrieved" });
  },

  async getById(req: Request, res: Response) {
    const category = await categoriesService.getById(req.params.id as string);
    return sendSuccess(res, category, { message: "Category retrieved" });
  },

  async create(req: Request, res: Response) {
    const category = await categoriesService.create(req.body);
    return sendSuccess(res, category, {
      statusCode: 201,
      message: "Category created",
    });
  },

  async update(req: Request, res: Response) {
    const category = await categoriesService.update(
      req.params.id as string,
      req.body,
    );
    return sendSuccess(res, category, { message: "Category updated" });
  },

  async remove(req: Request, res: Response) {
    const query = res.locals.query as { reassignToCategoryId?: string };
    const result = await categoriesService.remove(
      req.params.id as string,
      query?.reassignToCategoryId,
    );
    return sendSuccess(res, result, { message: result.message });
  },
};
