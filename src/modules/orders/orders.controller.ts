import type { Request, Response } from "express";
import { extractIdempotencyKey } from "../../common/utils/idempotency.js";
import { sendSuccess } from "../../common/utils/response.js";
import { ordersService } from "./orders.service.js";
import type { ListOrdersQuery } from "./orders.schema.js";

export const ordersController = {
  async createOrder(req: Request, res: Response) {
    const idempotencyKey = extractIdempotencyKey(
      req.headers["idempotency-key"],
    );
    const result = await ordersService.createOrderFromCart(
      req.user!.id,
      idempotencyKey,
      req.body,
    );

    if (result.replayed) {
      res.setHeader("Idempotency-Replayed", "true");
    }

    return sendSuccess(res, result.data, {
      statusCode: result.statusCode,
      message: result.replayed
        ? "Order retrieved from idempotency record"
        : "Order created successfully",
    });
  },

  async listOwnOrders(req: Request, res: Response) {
    const query = res.locals.query as ListOrdersQuery;
    const result = await ordersService.listOwnOrders(req.user!.id, query);
    return sendSuccess(res, result.items, {
      message: "Orders retrieved",
      meta: { pagination: result.pagination },
    });
  },

  async listAllOrders(_req: Request, res: Response) {
    const query = res.locals.query as ListOrdersQuery;
    const result = await ordersService.listAllOrders(query);
    return sendSuccess(res, result.items, {
      message: "Orders retrieved",
      meta: { pagination: result.pagination },
    });
  },

  async getOrder(req: Request, res: Response) {
    const order = await ordersService.getOrderById(
      req.params.id as string,
      req.user!,
    );
    return sendSuccess(res, order, { message: "Order retrieved" });
  },

  async cancelOrder(req: Request, res: Response) {
    const order = await ordersService.cancelOrder(
      req.params.id as string,
      req.user!,
    );
    return sendSuccess(res, order, { message: "Order cancelled" });
  },

  async updateStatus(req: Request, res: Response) {
    const order = await ordersService.updateOrderStatus(
      req.params.id as string,
      req.body,
    );
    return sendSuccess(res, order, { message: "Order status updated" });
  },
};
