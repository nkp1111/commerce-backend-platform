import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorize } from "../../middleware/authorization.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware.js";
import { uuidParamSchema } from "../../common/utils/pagination.js";
import { categoriesController } from "./categories.controller.js";
import {
  createCategorySchema,
  deleteCategoryQuerySchema,
  updateCategorySchema,
} from "./categories.schema.js";

const router = Router();

router.get("/", categoriesController.list);
router.get(
  "/:id",
  validateParams(uuidParamSchema),
  categoriesController.getById,
);

router.post(
  "/",
  authenticate,
  authorize("ADMIN"),
  validateBody(createCategorySchema),
  categoriesController.create,
);
router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateParams(uuidParamSchema),
  validateBody(updateCategorySchema),
  categoriesController.update,
);
router.delete(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  validateParams(uuidParamSchema),
  validateQuery(deleteCategoryQuerySchema),
  categoriesController.remove,
);

export default router;
