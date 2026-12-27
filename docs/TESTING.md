# Testing Guide

Tests use Node.js's built-in test runner (`node --test`) executed through `tsx`, paired with Supertest for HTTP assertions.

## Unit Tests (`tests/unit/`)

Fast, isolated, zero external dependencies:

- `money.test.ts` — Integer minor-unit math, decimal parsing, tax rounding
- `auth.test.ts` — Argon2id hash/verify, JWT claims & tampering, opaque refresh tokens, Zod schemas
- `orders.test.ts` — Order state machine transitions, idempotency header validation, ownership checks
- `payments.test.ts` — Mock payment intent creation, HMAC-SHA256 webhook verification & tampering detection
- `utils.test.ts` — `slugify`, `stableStringify`, `sanitizeFilename`, pagination, upload MIME/size validation

```bash
npm run test:unit
```

## Integration Tests (`tests/integration/`)

Require real PostgreSQL and Redis instances (configured via `TEST_DATABASE_URL` and `TEST_REDIS_URL`):

- Health checks (`/health/live`, `/health/ready`, `/metrics`)
- Auth registration, login, concurrent refresh rotation, reuse detection, logout-all
- RBAC and owner-only resource checks
- Category/Product CRUD, reassignment delete, Redis cache invalidation
- Transactional order creation, idempotency replay & payload conflict detection
- Concurrent stock race (5 parallel orders for stock=2 → exactly 2 succeed, 3 return 409, stock=0)
- Cancellation restock & illegal state transition rejection
- Signed payment webhook idempotency & order confirmation
- Outbox relay batch processing & notification worker deduplication
- File metadata ownership checks & Redis login rate limiting (`429`)

Each test case truncates database tables and flushes the test Redis DB in `beforeEach` so tests are isolated and order-independent.

```bash
docker compose up -d postgres redis
npx prisma migrate deploy
npm run test:integration
```
