import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import {
  hashPassword,
  verifyPassword,
} from "../../src/modules/auth/password.service.js";
import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from "../../src/modules/auth/token.service.js";
import {
  loginSchema,
  registerSchema,
} from "../../src/modules/auth/password.validate.js";

describe("auth password and token utilities", () => {
  it("hashes and verifies passwords using Argon2id", async () => {
    const hash = await hashPassword("StrongPass123!");
    assert.match(hash, /^\$argon2id\$/);
    assert.equal(await verifyPassword(hash, "StrongPass123!"), true);
    assert.equal(await verifyPassword(hash, "WrongPassword!"), false);
  });

  it("issues and verifies JWT access tokens with expected claims", () => {
    const token = createAccessToken({
      id: "11111111-1111-4111-8111-111111111111",
      role: "CUSTOMER",
    });

    const payload = verifyAccessToken(token) as jwt.JwtPayload;
    assert.equal(payload.sub, "11111111-1111-4111-8111-111111111111");
    assert.equal(payload.role, "CUSTOMER");
    assert.equal(payload.iss, "commerce-api");
    assert.equal(payload.aud, "commerce-client");
  });

  it("rejects JWT signed with wrong secret", () => {
    const forged = jwt.sign({ role: "ADMIN" }, "wrong-secret-key", {
      subject: "11111111-1111-4111-8111-111111111111",
      issuer: "commerce-api",
      audience: "commerce-client",
      algorithm: "HS256",
    });
    assert.throws(() => verifyAccessToken(forged));
  });

  it("generates unique opaque refresh tokens and deterministic SHA-256 hashes", () => {
    const t1 = createRefreshToken();
    const t2 = createRefreshToken();
    assert.notEqual(t1, t2);
    assert.equal(hashRefreshToken(t1).length, 64);
    assert.equal(hashRefreshToken(t1), hashRefreshToken(t1));
    assert.notEqual(hashRefreshToken(t1), hashRefreshToken(t2));
  });

  it("normalizes emails and validates registration/login schemas", () => {
    const parsed = registerSchema.parse({
      name: "  Alice  ",
      email: "  Alice@Example.COM ",
      password: "Password123!",
    });
    assert.equal(parsed.name, "Alice");
    assert.equal(parsed.email, "alice@example.com");

    assert.equal(
      registerSchema.safeParse({
        name: "A",
        email: "not-an-email",
        password: "short",
      }).success,
      false,
    );

    assert.equal(
      loginSchema.safeParse({ email: "user@example.com", password: "secret" })
        .success,
      true,
    );
  });
});
