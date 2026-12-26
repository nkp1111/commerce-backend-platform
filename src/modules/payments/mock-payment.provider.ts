import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import type {
  CreateProviderPaymentInput,
  CreateProviderPaymentResult,
  PaymentProvider,
} from "./payment-provider.interface.js";

/**
 * Development-only mock payment provider.
 * NEVER processes real cards or money. Uses HMAC-SHA256 webhook signatures
 * matching real-world provider patterns (e.g. Stripe / Razorpay).
 */
export class MockPaymentProvider implements PaymentProvider {
  public readonly name = "mock";

  async createPaymentIntent(
    input: CreateProviderPaymentInput,
  ): Promise<CreateProviderPaymentResult> {
    return {
      provider: this.name,
      providerPaymentId: `mock_pi_${randomUUID().replace(/-/g, "")}`,
      status: "REQUIRES_ACTION",
      clientActionData: {
        mode: "development_mock",
        note: "Trigger POST /api/v1/payments/webhook with HMAC signature to simulate settlement",
        amount: input.amount,
        currency: input.currency,
      },
    };
  }

  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean {
    if (!signatureHeader) return false;
    const expected = createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
      .update(rawBody)
      .digest("hex");

    const sigBuf = Buffer.from(signatureHeader, "utf8");
    const expectedBuf = Buffer.from(expected, "utf8");

    if (sigBuf.length !== expectedBuf.length) {
      return false;
    }

    return timingSafeEqual(sigBuf, expectedBuf);
  }
}

export function signMockWebhookPayload(rawBody: string | Buffer): string {
  return createHmac("sha256", env.PAYMENT_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
}
