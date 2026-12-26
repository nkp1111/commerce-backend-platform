import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { validateQuery } from "../../middleware/validate.middleware.js";
import { paginationQuerySchema } from "../../common/utils/pagination.js";
import { notificationsController } from "./notifications.controller.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  validateQuery(paginationQuerySchema),
  notificationsController.listMine,
);

export default router;
