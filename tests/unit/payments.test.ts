import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MockPaymentProvider,
  signMockWebhookPayload,
} from "../../src/modules/payments/mock-payment.provider.js";

describe("mock payment provider", () => {
  const provider = new MockPaymentProvider();

  it("creates a mock payment intent without touching external services", async () => {
    const result = await provider.createPaymentIntent({
      orderId: "11111111-1111-4111-8111-111111111111",
      amount: "99.95",
      currency: "USD",
      idempotencyKey: "pay-1",
    });

    assert.equal(result.provider, "mock");
    assert.match(result.providerPaymentId, /^mock_pi_/);
    assert.equal(result.status, "REQUIRES_ACTION");
  });

  it("verifies valid HMAC-SHA256 webhook signatures and rejects tampered payloads", () => {
    const rawBody = Buffer.from(
      JSON.stringify({ eventId: "evt_1", eventType: "payment.succeeded" }),
    );
    const sig = signMockWebhookPayload(rawBody);

    assert.equal(provider.verifyWebhookSignature(rawBody, sig), true);
    assert.equal(provider.verifyWebhookSignature(rawBody, "bad-sig"), false);

    const tampered = Buffer.from(
      JSON.stringify({ eventId: "evt_1", eventType: "payment.refunded" }),
    );
    assert.equal(provider.verifyWebhookSignature(tampered, sig), false);
  });
});
