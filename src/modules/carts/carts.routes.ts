import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import {
  validateBody,
  validateParams,
} from "../../middleware/validate.middleware.js";
import { cartsController } from "./carts.controller.js";
import {
  addCartItemSchema,
  cartItemParamSchema,
  updateCartItemSchema,
} from "./carts.schema.js";

const router = Router();

router.use(authenticate);

router.get("/", cartsController.getCart);
router.post("/items", validateBody(addCartItemSchema), cartsController.addItem);
router.patch(
  "/items/:productId",
  validateParams(cartItemParamSchema),
  validateBody(updateCartItemSchema),
  cartsController.updateItem,
);
router.delete(
  "/items/:productId",
  validateParams(cartItemParamSchema),
  cartsController.removeItem,
);
router.delete("/", cartsController.clearCart);

export default router;
