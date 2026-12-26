import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware.js";
import {
  validateBody,
  validateParams,
} from "../../middleware/validate.middleware.js";
import { uuidParamSchema } from "../../common/utils/pagination.js";
import { filesController } from "./files.controller.js";
import { createFileUploadSchema } from "./files.schema.js";

const router = Router();

router.use(authenticate);

router.post(
  "/upload-url",
  validateBody(createFileUploadSchema),
  filesController.createUploadUrl,
);
router.post("/", validateBody(createFileUploadSchema), filesController.create);
router.get("/:id", validateParams(uuidParamSchema), filesController.getById);
router.post(
  "/:id/confirm",
  validateParams(uuidParamSchema),
  filesController.confirmUpload,
);
router.get(
  "/:id/download-url",
  validateParams(uuidParamSchema),
  filesController.getDownloadUrl,
);
router.delete("/:id", validateParams(uuidParamSchema), filesController.remove);

export default router;
