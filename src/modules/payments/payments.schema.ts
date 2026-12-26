import { z } from "zod";

export const initiatePaymentSchema = z.object({
  orderId: z.string().uuid(),
});

export const paymentWebhookSchema = z.object({
  eventId: z.string().min(1).max(128),
  providerPaymentId: z.string().min(1).max(128),
  eventType: z.enum([
    "payment.succeeded",
    "payment.failed",
    "payment.cancelled",
    "payment.refunded",
  ]),
  failureReason: z.string().max(300).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type PaymentWebhookInput = z.infer<typeof paymentWebhookSchema>;
