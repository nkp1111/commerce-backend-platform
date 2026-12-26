export interface CreateProviderPaymentInput {
  orderId: string;
  amount: string;
  currency: string;
  idempotencyKey: string;
}

export interface CreateProviderPaymentResult {
  provider: string;
  providerPaymentId: string;
  status: "PENDING" | "REQUIRES_ACTION" | "SUCCEEDED" | "FAILED";
  clientActionData?: Record<string, unknown>;
}

/**
 * Provider-agnostic payment gateway contract.
 * Swap MockPaymentProvider with StripePaymentProvider / RazorpayPaymentProvider
 * in production without modifying orders or payment orchestration logic.
 */
export interface PaymentProvider {
  readonly name: string;
  createPaymentIntent(
    input: CreateProviderPaymentInput,
  ): Promise<CreateProviderPaymentResult>;
  verifyWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean;
}
