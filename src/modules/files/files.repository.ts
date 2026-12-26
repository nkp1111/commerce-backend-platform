import { prisma } from "../../database/prisma-client.js";
import type { FileStatus } from "../../generated/prisma/client.js";

export const filesRepository = {
  create(data: {
    ownerId: string;
    bucket: string;
    objectKey: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    status?: FileStatus;
  }) {
    return prisma.fileRecord.create({ data });
  },

  findById(id: string) {
    return prisma.fileRecord.findFirst({
      where: { id, status: { not: "DELETED" } },
    });
  },

  markUploaded(id: string) {
    return prisma.fileRecord.update({
      where: { id },
      data: { status: "UPLOADED" },
    });
  },

  markDeleted(id: string) {
    return prisma.fileRecord.update({
      where: { id },
      data: { status: "DELETED", deletedAt: new Date() },
    });
  },

  findOrphanedPending(olderThan: Date) {
    return prisma.fileRecord.findMany({
      where: {
        status: "PENDING_UPLOAD",
        createdAt: { lt: olderThan },
      },
      take: 100,
    });
  },
};
