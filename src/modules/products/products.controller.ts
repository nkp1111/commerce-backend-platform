import type { Request, Response } from "express";
import { sendSuccess } from "../../common/utils/response.js";
import { productsService } from "./products.service.js";
import type { ListProductsQuery } from "./products.schema.js";

export const productsController = {
  async list(req: Request, res: Response) {
    const query = res.locals.query as ListProductsQuery;
    const isAdmin = req.user?.role === "ADMIN";
    const result = await productsService.list(query, isAdmin);
    return sendSuccess(res, result.items, {
      message: "Products retrieved",
      meta: { pagination: result.pagination },
    });
  },

  async getById(req: Request, res: Response) {
    const isAdmin = req.user?.role === "ADMIN";
    const product = await productsService.getById(
      req.params.id as string,
      isAdmin,
    );
    return sendSuccess(res, product, { message: "Product retrieved" });
  },

  async create(req: Request, res: Response) {
    const product = await productsService.create(req.body);
    return sendSuccess(res, product, {
      statusCode: 201,
      message: "Product created",
    });
  },

  async update(req: Request, res: Response) {
    const product = await productsService.update(
      req.params.id as string,
      req.body,
    );
    return sendSuccess(res, product, { message: "Product updated" });
  },

  async remove(req: Request, res: Response) {
    const result = await productsService.remove(req.params.id as string);
    return sendSuccess(res, result, { message: result.message });
  },
};
