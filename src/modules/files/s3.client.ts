import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../config/env.js";

export const s3Client = new S3Client({
  region: env.AWS_REGION,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  ...(env.AWS_ENDPOINT_URL ? { endpoint: env.AWS_ENDPOINT_URL } : {}),
  ...(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
    ? {
        credentials: {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        },
      }
    : {}),
});

export const s3Storage = {
  async getPresignedUploadUrl(params: {
    bucket: string;
    key: string;
    contentType: string;
    contentLength: number;
    expiresInSeconds?: number;
  }): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ContentType: params.contentType,
      ContentLength: params.contentLength,
      ServerSideEncryption: "AES256",
    });
    return getSignedUrl(s3Client, command, {
      expiresIn: params.expiresInSeconds ?? env.S3_PRESIGN_EXPIRES_SECONDS,
    });
  },

  async getPresignedDownloadUrl(params: {
    bucket: string;
    key: string;
    downloadFilename: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: params.bucket,
      Key: params.key,
      ResponseContentDisposition: `attachment; filename="${params.downloadFilename}"`,
    });
    return getSignedUrl(s3Client, command, {
      expiresIn: params.expiresInSeconds ?? env.S3_PRESIGN_EXPIRES_SECONDS,
    });
  },

  async objectExists(bucket: string, key: string): Promise<boolean> {
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  },

  async deleteObject(bucket: string, key: string): Promise<void> {
    await s3Client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  },
};
