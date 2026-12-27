import "../helpers/test-env.js";
import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../../src/app.js";
import { prisma } from "../../src/database/prisma-client.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "../../src/database/prisma.js";
import {
  connectRedis,
  disconnectRedis,
  redisClient,
} from "../../src/redis/redis.js";
import { hashPassword } from "../../src/modules/auth/password.service.js";
import { signMockWebhookPayload } from "../../src/modules/payments/mock-payment.provider.js";
import { processOutboxBatch } from "../../src/workers/outbox.worker.js";
import { handleOrderEventMessage } from "../../src/workers/notification.worker.js";
import { resetDatabase, resetRedis } from "../helpers/test-env.js";

async function createAdminUser() {
  const passwordHash = await hashPassword("AdminPass123!");
  const admin = await prisma.user.create({
    data: {
      name: "Admin User",
      email: "admin@test.local",
      passwordHash,
      role: "ADMIN",
    },
  });

  const loginRes = await request(app).post("/api/v1/auth/login").send({
    email: "admin@test.local",
    password: "AdminPass123!",
  });

  return {
    admin,
    accessToken: loginRes.body.data.accessToken as string,
    refreshToken: loginRes.body.data.refreshToken as string,
  };
}

async function registerCustomer(email: string, name = "Customer User") {
  const res = await request(app).post("/api/v1/auth/register").send({
    name,
    email,
    password: "CustomerPass123!",
  });
  return {
    user: res.body.data.user,
    accessToken: res.body.data.accessToken as string,
    refreshToken: res.body.data.refreshToken as string,
  };
}

describe("Commerce Backend API — Integration Tests (PostgreSQL + Redis)", () => {
  before(async () => {
    await connectDatabase();
    await connectRedis();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    await resetRedis(redisClient);
  });

  after(async () => {
    await disconnectRedis();
    await disconnectDatabase();
  });

  it("exposes healthy liveness, readiness, and metrics endpoints", async () => {
    const live = await request(app).get("/health/live");
    assert.equal(live.status, 200);
    assert.equal(live.body.status, "alive");

    const ready = await request(app).get("/health/ready");
    assert.equal(ready.status, 200);
    assert.equal(ready.body.status, "ready");
    assert.equal(ready.body.checks.postgres, "ok");
    assert.equal(ready.body.checks.redis, "ok");

    const metricsRes = await request(app).get("/metrics");
    assert.equal(metricsRes.status, 200);
    assert.equal(metricsRes.body.success, true);
  });

  it("handles registration, login, refresh rotation, reuse detection, and logout", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Alice",
      email: "  ALICE@Example.COM ",
      password: "Password123!",
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.data.user.email, "alice@example.com");
    assert.equal(reg.body.data.user.passwordHash, undefined);

    const dup = await request(app).post("/api/v1/auth/register").send({
      name: "Alice 2",
      email: "alice@example.com",
      password: "Password123!",
    });
    assert.equal(dup.status, 409);

    const badLogin = await request(app).post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "WrongPassword!",
    });
    assert.equal(badLogin.status, 401);

    const firstRefresh = reg.body.data.refreshToken as string;

    // Concurrent refresh race: exactly ONE succeeds, the other fails with reuse detection
    const [r1, r2] = await Promise.all([
      request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: firstRefresh }),
      request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: firstRefresh }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 401]);

    // After reuse detection, the entire token family is revoked
    const winner = r1.status === 200 ? r1 : r2;
    const followUp = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: winner.body.data.refreshToken });
    assert.equal(followUp.status, 401);

    // Fresh login + logout-all
    const login = await request(app).post("/api/v1/auth/login").send({
      email: "alice@example.com",
      password: "Password123!",
    });
    assert.equal(login.status, 200);

    const logoutAll = await request(app)
      .post("/api/v1/auth/logout-all")
      .set("Authorization", `Bearer ${login.body.data.accessToken}`);
    assert.equal(logoutAll.status, 200);

    const afterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: login.body.data.refreshToken });
    assert.equal(afterLogout.status, 401);

    // Empty-body logout (Express 5 req.body === undefined) must succeed cleanly
    const emptyLogout = await request(app).post("/api/v1/auth/logout");
    assert.equal(emptyLogout.status, 200);
  });

  it("enforces role authorization and user self-service profile updates", async () => {
    const { accessToken: adminToken } = await createAdminUser();
    const customer = await registerCustomer("bob@test.local", "Bob");
    const other = await registerCustomer("carol@test.local", "Carol");

    // Customer cannot list all users
    const denied = await request(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${customer.accessToken}`);
    assert.equal(denied.status, 403);

    // Customer cannot read another user's profile
    const crossRead = await request(app)
      .get(`/api/v1/users/${other.user.id}`)
      .set("Authorization", `Bearer ${customer.accessToken}`);
    assert.equal(crossRead.status, 403);

    // Update own profile
    const updated = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${customer.accessToken}`)
      .send({ name: "Bob Updated" });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.name, "Bob Updated");

    // Admin can list and filter users
    const list = await request(app)
      .get("/api/v1/users?search=Bob&page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.meta.pagination.total, 1);
  });

  it("manages categories, products, and invalidates Redis cache on update", async () => {
    const { accessToken: adminToken } = await createAdminUser();

    const cat1 = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Electronics", description: "Devices" });
    assert.equal(cat1.status, 201);

    const cat2 = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Accessories" });
    assert.equal(cat2.status, 201);

    const prod = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Studio Headphones",
        sku: "HD-001",
        price: "199.99",
        stock: 10,
        categoryId: cat1.body.data.id,
      });
    assert.equal(prod.status, 201);
    const productId = prod.body.data.id as string;

    // Cannot delete category with products without reassignment
    const delFail = await request(app)
      .delete(`/api/v1/categories/${cat1.body.data.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delFail.status, 409);

    // Populate detail cache
    const firstGet = await request(app).get(`/api/v1/products/${productId}`);
    assert.equal(firstGet.status, 200);
    assert.equal(firstGet.body.data.price, "199.99");

    // Update product price -> must invalidate cache
    const patch = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ price: "149.99" });
    assert.equal(patch.status, 200);

    const secondGet = await request(app).get(`/api/v1/products/${productId}`);
    assert.equal(secondGet.status, 200);
    assert.equal(secondGet.body.data.price, "149.99");

    // Reassign and delete category -> must invalidate cached product detail
    const delOk = await request(app)
      .delete(
        `/api/v1/categories/${cat1.body.data.id}?reassignToCategoryId=${cat2.body.data.id}`,
      )
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delOk.status, 200);

    const afterReassign = await request(app).get(
      `/api/v1/products/${productId}`,
    );
    assert.equal(afterReassign.status, 200);
    assert.equal(afterReassign.body.data.category.id, cat2.body.data.id);
  });

  it("creates orders transactionally, enforces idempotency, prevents overselling under concurrency, and restores stock on cancel", async () => {
    const { accessToken: adminToken } = await createAdminUser();
    const cat = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Limited" });

    const prod = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Limited Sneaker",
        sku: "SNK-001",
        price: "120.00",
        stock: 2,
        categoryId: cat.body.data.id,
      });
    const productId = prod.body.data.id as string;

    // 5 distinct customers each put quantity 1 in cart
    const customers = await Promise.all(
      [1, 2, 3, 4, 5].map((i) => registerCustomer(`buyer${i}@test.local`)),
    );

    for (const c of customers) {
      const addRes = await request(app)
        .post("/api/v1/cart/items")
        .set("Authorization", `Bearer ${c.accessToken}`)
        .send({ productId, quantity: 1 });
      assert.equal(addRes.status, 201);
    }

    // Fire 5 simultaneous order requests competing for stock=2
    const results = await Promise.all(
      customers.map((c, idx) =>
        request(app)
          .post("/api/v1/orders")
          .set("Authorization", `Bearer ${c.accessToken}`)
          .set("Idempotency-Key", `race-order-${idx}`)
          .send({}),
      ),
    );

    const succeeded = results.filter((r) => r.status === 201);
    const failed = results.filter((r) => r.status === 409);

    assert.equal(succeeded.length, 2, "Exactly 2 orders must succeed");
    assert.equal(failed.length, 3, "Exactly 3 orders must fail due to stock");

    const updatedProduct = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
    });
    assert.equal(updatedProduct.stock, 0, "Stock must never go negative");

    // Verify idempotency replay for winning order
    const winningIdx = results.findIndex((r) => r.status === 201);
    const winner = customers[winningIdx];
    const winningOrderId = results[winningIdx].body.data.id;

    const replay = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${winner.accessToken}`)
      .set("Idempotency-Key", `race-order-${winningIdx}`)
      .send({});
    assert.equal(replay.status, 201);
    assert.equal(replay.body.data.id, winningOrderId);
    assert.equal(replay.headers["idempotency-replayed"], "true");

    // Different payload with same idempotency key -> 409
    const conflict = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${winner.accessToken}`)
      .set("Idempotency-Key", `race-order-${winningIdx}`)
      .send({ notes: "different payload" });
    assert.equal(conflict.status, 409);

    // Cancel winning order -> restores stock to 1
    const cancel = await request(app)
      .post(`/api/v1/orders/${winningOrderId}/cancel`)
      .set("Authorization", `Bearer ${winner.accessToken}`);
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.data.status, "CANCELLED");

    const restocked = await prisma.product.findUniqueOrThrow({
      where: { id: productId },
    });
    assert.equal(restocked.stock, 1);

    // Illegal transition after cancellation
    const illegal = await request(app)
      .patch(`/api/v1/orders/${winningOrderId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "SHIPPED" });
    assert.equal(illegal.status, 409);
  });

  it("handles payment initiation, signed webhook idempotency, outbox relay, and notification worker idempotency", async () => {
    const { accessToken: adminToken } = await createAdminUser();
    const customer = await registerCustomer("payer@test.local", "Payer");

    const cat = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Books" });
    const prod = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Designing Data-Intensive Apps",
        sku: "BK-001",
        price: "49.50",
        stock: 5,
        categoryId: cat.body.data.id,
      });

    await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${customer.accessToken}`)
      .send({ productId: prod.body.data.id, quantity: 2 });

    const orderRes = await request(app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${customer.accessToken}`)
      .set("Idempotency-Key", "pay-flow-order-1")
      .send({});
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.data.totalAmount, "99.00");

    const paymentRes = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${customer.accessToken}`)
      .set("Idempotency-Key", "pay-intent-1")
      .send({ orderId: orderRes.body.data.id });
    assert.equal(paymentRes.status, 201);
    const providerPaymentId = paymentRes.body.data.providerPaymentId as string;

    const webhookPayload = JSON.stringify({
      eventId: "evt_mock_001",
      providerPaymentId,
      eventType: "payment.succeeded",
    });

    // Reject unsigned webhook
    const badSig = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("X-Webhook-Signature", "invalid")
      .send(webhookPayload);
    assert.equal(badSig.status, 401);

    // Two concurrent identical signed webhooks -> both return 200, exactly one processes
    const signature = signMockWebhookPayload(webhookPayload);
    const [wh1, wh2] = await Promise.all([
      request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("X-Webhook-Signature", signature)
        .send(webhookPayload),
      request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("X-Webhook-Signature", signature)
        .send(webhookPayload),
    ]);
    assert.equal(wh1.status, 200);
    assert.equal(wh2.status, 200);
    const dupFlags = [wh1.body.data.duplicate, wh2.body.data.duplicate].sort();
    assert.deepEqual(dupFlags, [false, true]);

    const confirmedOrder = await prisma.order.findUniqueOrThrow({
      where: { id: orderRes.body.data.id },
    });
    assert.equal(confirmedOrder.status, "CONFIRMED");

    // Process outbox events using injected publisher
    const published: Array<{
      eventId: string;
      aggregateType: string;
      aggregateId: string;
      eventType: string;
      payload: Record<string, unknown>;
      occurredAt: string;
    }> = [];

    const outboxResult = await processOutboxBatch(async (msg) => {
      published.push(msg);
      return `sqs-msg-${msg.eventId}`;
    });

    assert.ok(outboxResult.published >= 2);
    assert.equal(outboxResult.failed, 0);

    // Process notification event twice -> second run must be deduplicated
    const orderEvent = published.find((e) => e.eventType === "ORDER_CREATED")!;
    const n1 = await handleOrderEventMessage(orderEvent);
    const n2 = await handleOrderEventMessage(orderEvent);
    assert.equal(n1.duplicate, false);
    assert.equal(n2.duplicate, true);

    const notifRes = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${customer.accessToken}`);
    assert.equal(notifRes.status, 200);
    assert.equal(notifRes.body.data.length, 1);
    assert.equal(notifRes.body.data[0].status, "SENT");
  });

  it("enforces file metadata ownership and Redis login rate limiting", async () => {
    const owner = await registerCustomer("owner@test.local");
    const other = await registerCustomer("other@test.local");

    const fileRes = await request(app)
      .post("/api/v1/files")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        originalName: "invoice.pdf",
        mimeType: "application/pdf",
        sizeBytes: 4096,
      });
    assert.equal(fileRes.status, 201);
    assert.ok(fileRes.body.data.uploadUrl);
    assert.equal(
      fileRes.body.data.requiredHeaders["x-amz-server-side-encryption"],
      "AES256",
    );
    const fileId = fileRes.body.data.file.id as string;

    // Cannot generate download URL before upload is confirmed
    const earlyDownload = await request(app)
      .get(`/api/v1/files/${fileId}/download-url`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    assert.equal(earlyDownload.status, 409);

    const denied = await request(app)
      .get(`/api/v1/files/${fileId}`)
      .set("Authorization", `Bearer ${other.accessToken}`);
    assert.equal(denied.status, 403);

    const allowed = await request(app)
      .get(`/api/v1/files/${fileId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`);
    assert.equal(allowed.status, 200);

    // Trigger Redis login rate limit (AUTH_RATE_LIMIT_MAX_REQUESTS=5)
    let got429 = false;
    for (let i = 0; i < 8; i++) {
      const attempt = await request(app).post("/api/v1/auth/login").send({
        email: "ratelimit@test.local",
        password: "WrongPassword123!",
      });
      if (attempt.status === 429) {
        got429 = true;
        break;
      }
    }
    assert.equal(got429, true, "Expected Redis rate limiter to return 429");
  });
});
