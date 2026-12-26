export const EVENT_TYPES = {
  USER_REGISTERED: "USER_REGISTERED",
  ORDER_CREATED: "ORDER_CREATED",
  ORDER_CONFIRMED: "ORDER_CONFIRMED",
  ORDER_SHIPPED: "ORDER_SHIPPED",
  ORDER_CANCELLED: "ORDER_CANCELLED",
  PAYMENT_SUCCEEDED: "PAYMENT_SUCCEEDED",
  PAYMENT_FAILED: "PAYMENT_FAILED",
} as const;

export type EventType = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export const ORDER_TRANSITIONS: Record<string, readonly string[]> = {
  PENDING: ["CONFIRMED", "CANCELLED", "FAILED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED", "FAILED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
  FAILED: [],
};

export const CUSTOMER_CANCELLABLE_ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
] as const;

export const ALLOWED_UPLOAD_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
] as const;

export const REDIS_KEYS = {
  productListPrefix: "products:list:",
  productDetailPrefix: "products:detail:",
  productVersionKey: "products:version",
  userProfilePrefix: "users:profile:",
  rateLimitPrefix: "rl:",
  idempotencyLockPrefix: "idem:lock:",
  lockPrefix: "lock:",
  pubsubChannel: "commerce:events",
} as const;

export const DEFAULT_TTL = {
  productListSeconds: 120,
  productDetailSeconds: 300,
  negativeCacheSeconds: 30,
  userProfileSeconds: 180,
  idempotencyHours: 24,
  idempotencyLockSeconds: 15,
} as const;
