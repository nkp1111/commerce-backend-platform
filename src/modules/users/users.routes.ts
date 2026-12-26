import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorize } from "../../middleware/authorization.middleware.js";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware.js";
import { uuidParamSchema } from "../../common/utils/pagination.js";
import { usersController } from "./users.controller.js";
import {
  changePasswordSchema,
  listUsersQuerySchema,
  updateProfileSchema,
} from "./users.schema.js";

const router = Router();

router.use(authenticate);

// Current user self-service endpoints (must precede /:id)
router.get("/me", usersController.getMe);
router.patch(
  "/me",
  validateBody(updateProfileSchema),
  usersController.updateMe,
);
router.post(
  "/me/change-password",
  validateBody(changePasswordSchema),
  usersController.changePassword,
);
router.post("/me/deactivate", usersController.deactivateMe);

// Admin user listing
router.get(
  "/",
  authorize("ADMIN"),
  validateQuery(listUsersQuerySchema),
  usersController.listUsers,
);

// Owner or Admin lookup
router.get("/:id", validateParams(uuidParamSchema), usersController.getUser);

// Admin deactivate user
router.post(
  "/:id/deactivate",
  authorize("ADMIN"),
  validateParams(uuidParamSchema),
  usersController.deactivateUser,
);

export default router;
