import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorize } from "../../middleware/authorization.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware.js";
import { uuidParamSchema } from "../../common/utils/pagination.js";
import { ordersController } from "./orders.controller.js";
import {
  createOrderSchema,
  listOrdersQuerySchema,
  updateOrderStatusSchema,
} from "./orders.schema.js";

const router = Router();

router.use(authenticate);

// Admin list all orders
router.get(
  "/admin",
  authorize("ADMIN"),
  validateQuery(listOrdersQuerySchema),
  ordersController.listAllOrders,
);

// Customer endpoints
router.post("/", validateBody(createOrderSchema), ordersController.createOrder);
router.get(
  "/",
  validateQuery(listOrdersQuerySchema),
  ordersController.listOwnOrders,
);
router.get("/:id", validateParams(uuidParamSchema), ordersController.getOrder);
router.post(
  "/:id/cancel",
  validateParams(uuidParamSchema),
  ordersController.cancelOrder,
);

// Admin status transitions
router.patch(
  "/:id/status",
  authorize("ADMIN"),
  validateParams(uuidParamSchema),
  validateBody(updateOrderStatusSchema),
  ordersController.updateStatus,
);

export default router;
