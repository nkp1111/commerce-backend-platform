import { Router } from "express";
import {
  authenticate,
  optionalAuthenticate,
} from "../../middleware/auth.middleware.js";
import { authorize } from "../../middleware/authorization.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware.js";
import { uuidParamSchema } from "../../common/utils/pagination.js";
import { productsController } from "./products.controller.js";
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
} from "./products.schema.js";

const router = Router();

router.get(
  "/",
  optionalAuthenticate,
  validateQuery(listProductsQuerySchema),
  productsController.list,
);
router.get(
  "/:id",
  optionalAuthenticate,
  validateParams(uuidParamSchema),
  productsController.getById,
);

router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(createProductSchema),
  productsController.create,
);
router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateParams(uuidParamSchema),
  validateBody(updateProductSchema),
  productsController.update,
);
router.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateParams(uuidParamSchema),
  productsController.remove,
);

export default router;
