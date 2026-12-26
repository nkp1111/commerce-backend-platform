import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

const moneyStringSchema = z
  .union([z.string(), z.number()])
  .transform((val) => String(val).trim())
  .refine((val) => /^\d+(\.\d{1,2})?$/.test(val), {
    message: "Price must be a non-negative amount with up to 2 decimal places",
  });

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(180)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  description: z.string().trim().max(4000).optional(),
  sku: z.string().trim().min(2).max(64),
  price: moneyStringSchema,
  stock: z.coerce.number().int().min(0).default(0),
  images: z.array(z.string().url()).max(10).default([]),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("ACTIVE"),
  categoryId: z.string().uuid(),
});

export const updateProductSchema = createProductSchema.partial();

export const listProductsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
  minPrice: moneyStringSchema.optional(),
  maxPrice: moneyStringSchema.optional(),
  sortBy: z.enum(["price", "createdAt", "name"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
