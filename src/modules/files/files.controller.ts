import type { Request, Response } from "express";
import { sendSuccess } from "../../common/utils/response.js";
import { filesService } from "./files.service.js";

export const filesController = {
  async create(req: Request, res: Response) {
    const result = await filesService.createFile(req.user!.id, req.body);
    return sendSuccess(res, result, {
      statusCode: 201,
      message: "File record created with presigned upload URL",
    });
  },

  async createUploadUrl(req: Request, res: Response) {
    const result = await filesService.createUploadUrl(req.user!.id, req.body);
    return sendSuccess(res, result, {
      statusCode: 201,
      message: "Presigned upload URL generated",
    });
  },

  async getById(req: Request, res: Response) {
    const file = await filesService.getFile(req.params.id as string, req.user!);
    return sendSuccess(res, file, { message: "File metadata retrieved" });
  },

  async confirmUpload(req: Request, res: Response) {
    const file = await filesService.confirmUpload(
      req.params.id as string,
      req.user!,
    );
    return sendSuccess(res, file, { message: "File upload confirmed" });
  },

  async getDownloadUrl(req: Request, res: Response) {
    const result = await filesService.getDownloadUrl(
      req.params.id as string,
      req.user!,
    );
    return sendSuccess(res, result, {
      message: "Presigned download URL generated",
    });
  },

  async remove(req: Request, res: Response) {
    const result = await filesService.deleteFile(
      req.params.id as string,
      req.user!,
    );
    return sendSuccess(res, result, { message: result.message });
  },
};
