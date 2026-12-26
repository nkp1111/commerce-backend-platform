import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isValidOrderTransition } from "../../src/modules/orders/orders.service.js";
import { extractIdempotencyKey } from "../../src/common/utils/idempotency.js";
import { assertOwnerOrAdmin } from "../../src/middleware/authorization.middleware.js";
import { AppError } from "../../src/common/errors/app-error.js";

describe("order state machine, idempotency, and authorization rules", () => {
  it("allows legal order state transitions", () => {
    assert.equal(isValidOrderTransition("PENDING", "CONFIRMED"), true);
    assert.equal(isValidOrderTransition("PENDING", "CANCELLED"), true);
    assert.equal(isValidOrderTransition("PENDING", "FAILED"), true);
    assert.equal(isValidOrderTransition("CONFIRMED", "PROCESSING"), true);
    assert.equal(isValidOrderTransition("PROCESSING", "SHIPPED"), true);
    assert.equal(isValidOrderTransition("SHIPPED", "DELIVERED"), true);
  });

  it("rejects illegal order state transitions", () => {
    assert.equal(isValidOrderTransition("PENDING", "DELIVERED"), false);
    assert.equal(isValidOrderTransition("PENDING", "SHIPPED"), false);
    assert.equal(isValidOrderTransition("DELIVERED", "CANCELLED"), false);
    assert.equal(isValidOrderTransition("CANCELLED", "CONFIRMED"), false);
    assert.equal(isValidOrderTransition("FAILED", "PROCESSING"), false);
  });

  it("validates Idempotency-Key header strictly", () => {
    assert.equal(extractIdempotencyKey("  order-key-123  "), "order-key-123");
    assert.throws(() => extractIdempotencyKey(undefined), AppError);
    assert.throws(() => extractIdempotencyKey("   "), AppError);
    assert.throws(() => extractIdempotencyKey("x".repeat(129)), AppError);
  });

  it("enforces resource ownership for customers while permitting admins", () => {
    const ownerId = "user-1";
    const otherId = "user-2";

    assert.doesNotThrow(() =>
      assertOwnerOrAdmin({ id: ownerId, role: "CUSTOMER" }, ownerId),
    );
    assert.doesNotThrow(() =>
      assertOwnerOrAdmin({ id: otherId, role: "ADMIN" }, ownerId),
    );
    assert.throws(
      () => assertOwnerOrAdmin({ id: otherId, role: "CUSTOMER" }, ownerId),
      (err: unknown) => err instanceof AppError && err.statusCode === 403,
    );
  });
});
