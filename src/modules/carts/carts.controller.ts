import type { Request, Response } from "express";
import { sendSuccess } from "../../common/utils/response.js";
import { cartsService } from "./carts.service.js";

export const cartsController = {
  async getCart(req: Request, res: Response) {
    const cart = await cartsService.getCart(req.user!.id);
    return sendSuccess(res, cart, { message: "Cart retrieved" });
  },

  async addItem(req: Request, res: Response) {
    const cart = await cartsService.addItem(req.user!.id, req.body);
    return sendSuccess(res, cart, {
      statusCode: 201,
      message: "Item added to cart",
    });
  },

  async updateItem(req: Request, res: Response) {
    const cart = await cartsService.updateItem(
      req.user!.id,
      req.params.productId as string,
      req.body,
    );
    return sendSuccess(res, cart, { message: "Cart item updated" });
  },

  async removeItem(req: Request, res: Response) {
    const cart = await cartsService.removeItem(
      req.user!.id,
      req.params.productId as string,
    );
    return sendSuccess(res, cart, { message: "Item removed from cart" });
  },

  async clearCart(req: Request, res: Response) {
    const cart = await cartsService.clearCart(req.user!.id);
    return sendSuccess(res, cart, { message: "Cart cleared" });
  },
};
