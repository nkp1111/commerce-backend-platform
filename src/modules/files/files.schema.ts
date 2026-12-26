import { z } from "zod";
import { ALLOWED_UPLOAD_MIME_TYPES } from "../../common/constants/index.js";
import { env } from "../../config/env.js";

export const createFileUploadSchema = z.object({
  originalName: z.string().trim().min(1).max(200),
  mimeType: z.enum(ALLOWED_UPLOAD_MIME_TYPES),
  sizeBytes: z.coerce
    .number()
    .int()
    .positive()
    .max(
      env.MAX_FILE_SIZE_BYTES,
      `File exceeds max size of ${env.MAX_FILE_SIZE_BYTES} bytes`,
    ),
});

export type CreateFileUploadInput = z.infer<typeof createFileUploadSchema>;
