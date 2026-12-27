import { randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../common/errors/app-error.js";
import { sanitizeFilename } from "../../common/utils/strings.js";
import { logger } from "../../config/logger.js";
import { assertOwnerOrAdmin } from "../../middleware/authorization.middleware.js";
import type { UserRoleType } from "../../common/types/index.js";
import { filesRepository } from "./files.repository.js";
import { s3Storage } from "./s3.client.js";
import type { CreateFileUploadInput } from "./files.schema.js";

function buildSafeObjectKey(ownerId: string, originalName: string): string {
  const safeName = sanitizeFilename(originalName) || "file";
  const datePrefix = new Date().toISOString().slice(0, 10);
  return `uploads/${ownerId}/${datePrefix}/${randomUUID()}-${safeName}`;
}

export const filesService = {
  /**
   * Registers file metadata in PostgreSQL and returns a presigned S3 PUT URL.
   * Clients upload bytes directly to private S3 — never buffering large files through the API.
   */
  async createUploadUrl(ownerId: string, input: CreateFileUploadInput) {
    const objectKey = buildSafeObjectKey(ownerId, input.originalName);
    const bucket = env.S3_BUCKET_NAME;

    const record = await filesRepository.create({
      ownerId,
      bucket,
      objectKey,
      originalName: sanitizeFilename(input.originalName) || "file",
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      status: "PENDING_UPLOAD",
    });

    const uploadUrl = await s3Storage.getPresignedUploadUrl({
      bucket,
      key: objectKey,
      contentType: input.mimeType,
      contentLength: input.sizeBytes,
    });

    return {
      file: record,
      uploadUrl,
      expiresInSeconds: env.S3_PRESIGN_EXPIRES_SECONDS,
      method: "PUT",
      requiredHeaders: {
        "Content-Type": input.mimeType,
        "Content-Length": String(input.sizeBytes),
        "x-amz-server-side-encryption": "AES256",
      },
    };
  },

  /**
   * Creates a file metadata record (POST /files) and returns presigned upload details.
   */
  async createFile(ownerId: string, input: CreateFileUploadInput) {
    return filesService.createUploadUrl(ownerId, input);
  },

  async getFile(fileId: string, actor: { id: string; role: UserRoleType }) {
    const file = await filesRepository.findById(fileId);
    if (!file) {
      throw new AppError("File not found", 404, "NOT_FOUND");
    }
    assertOwnerOrAdmin(actor, file.ownerId);
    return file;
  },

  async confirmUpload(
    fileId: string,
    actor: { id: string; role: UserRoleType },
  ) {
    const file = await filesService.getFile(fileId, actor);
    if (file.status === "UPLOADED") {
      return file;
    }

    const exists = await s3Storage.objectExists(file.bucket, file.objectKey);
    if (!exists) {
      throw new AppError(
        "Uploaded object was not found in S3 storage",
        400,
        "BAD_REQUEST",
      );
    }

    return filesRepository.markUploaded(file.id);
  },

  async getDownloadUrl(
    fileId: string,
    actor: { id: string; role: UserRoleType },
  ) {
    const file = await filesService.getFile(fileId, actor);
    if (file.status !== "UPLOADED") {
      throw new AppError(
        "File upload has not been confirmed yet",
        409,
        "CONFLICT",
      );
    }
    const downloadUrl = await s3Storage.getPresignedDownloadUrl({
      bucket: file.bucket,
      key: file.objectKey,
      downloadFilename: file.originalName,
    });

    return {
      fileId: file.id,
      downloadUrl,
      expiresInSeconds: env.S3_PRESIGN_EXPIRES_SECONDS,
    };
  },

  async deleteFile(fileId: string, actor: { id: string; role: UserRoleType }) {
    const file = await filesService.getFile(fileId, actor);

    try {
      await s3Storage.deleteObject(file.bucket, file.objectKey);
    } catch (err) {
      logger.warn(
        { err, fileId: file.id, objectKey: file.objectKey },
        "Failed to delete S3 object during file deletion (marking metadata deleted)",
      );
    }

    await filesRepository.markDeleted(file.id);
    return { message: "File deleted successfully" };
  },

  async cleanupOrphanedUploads(maxAgeMinutes = 60): Promise<number> {
    const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
    const orphans = await filesRepository.findOrphanedPending(cutoff);
    let cleaned = 0;

    for (const file of orphans) {
      try {
        await s3Storage.deleteObject(file.bucket, file.objectKey);
      } catch {
        // Object may never have been uploaded; still mark metadata deleted
      }
      await filesRepository.markDeleted(file.id);
      cleaned += 1;
    }

    return cleaned;
  },
};
