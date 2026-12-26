import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import {
  validateBody,
  validateParams,
} from "../../middleware/validate.middleware.js";
import { uuidParamSchema } from "../../common/utils/pagination.js";
import { paymentsController } from "./payments.controller.js";
import {
  initiatePaymentSchema,
  paymentWebhookSchema,
} from "./payments.schema.js";

const router = Router();

// Public webhook endpoint authenticated via HMAC-SHA256 signature verification
router.post(
  "/webhook",
  validateBody(paymentWebhookSchema),
  paymentsController.webhook,
);

router.post(
  "/",
  authenticate,
  validateBody(initiatePaymentSchema),
  paymentsController.initiate,
);
router.get(
  "/:id",
  authenticate,
  validateParams(uuidParamSchema),
  paymentsController.getById,
);

export default router;
