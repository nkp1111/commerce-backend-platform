import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: {
    statusCode?: number;
    message?: string;
    meta?: Record<string, unknown>;
  },
) {
  const statusCode = options?.statusCode ?? 200;
  const body: {
    success: true;
    data: T;
    message: string;
    meta?: Record<string, unknown>;
  } = {
    success: true,
    data,
    message: options?.message ?? "Request completed successfully",
  };

  if (options?.meta) {
    body.meta = options.meta;
  }

  return res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
) {
  const error: {
    code: string;
    message: string;
    details?: unknown;
  } = {
    code,
    message,
  };

  if (details !== undefined) {
    error.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    error,
  });
}
