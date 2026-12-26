import { z } from "zod";
import { paginationQuerySchema } from "../../common/utils/pagination.js";

export const shippingAddressSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  line1: z.string().trim().min(2).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(2).max(30),
  country: z
    .string()
    .trim()
    .length(2)
    .transform((v) => v.toUpperCase()),
});

export const createOrderSchema = z.object({
  shippingAddress: shippingAddressSchema.optional(),
  notes: z.string().trim().max(500).optional(),
});

export const orderStatusValues = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "FAILED",
] as const;

export const updateOrderStatusSchema = z.object({
  status: z.enum(orderStatusValues),
  reason: z.string().trim().max(300).optional(),
});

export const listOrdersQuerySchema = paginationQuerySchema.extend({
  status: z.enum(orderStatusValues).optional(),
  userId: z.string().uuid().optional(),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
