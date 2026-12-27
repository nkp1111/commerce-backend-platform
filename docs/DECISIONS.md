# Architecture Decision Records (ADRs)

## ADR-001: Modular Monolith + Separate Worker Process

**Decision:** Keep HTTP API domains in a modular monolith (`src/modules/*`) and run background processing (`src/workers/*`) as a separate process from the same Docker image.
**Rationale:** Simplifies transactions, local development, and type safety compared to early microservices, while letting ECS scale API and worker workloads independently.

## ADR-002: Express 5 + Zod + Prisma 7 (`@prisma/adapter-pg`)

**Decision:** Stay on Express 5 with explicit Zod schemas and Prisma 7's pg driver adapter.
**Rationale:** Express 5 natively forwards async rejections to error middleware; Zod gives runtime validation + TypeScript inference; Prisma 7 driver adapters allow explicit `pg.Pool` tuning.

## ADR-003: Integer Minor-Unit Money Arithmetic

**Decision:** Store money as PostgreSQL `DECIMAL(12, 2)` and compute in `BigInt` cents inside `src/common/utils/money.ts`.
**Rationale:** Eliminates IEEE-754 rounding errors (e.g., `0.1 + 0.2 = 0.30000000000000004`).

## ADR-004: Conditional Atomic Stock Decrement over Pessimistic Table Locks

**Decision:** Use `UPDATE products SET stock = stock - qty WHERE id = ? AND stock >= qty` inside the order transaction with deterministic `productId` ordering.
**Rationale:** Prevents overselling under concurrent requests with minimal lock contention and avoids deadlocks across multi-item carts.

## ADR-005: PostgreSQL-Backed Idempotency + Transactional Outbox

**Decision:** Anchor both idempotency (`idempotency_records`) and event publishing (`outbox_events`) in PostgreSQL inside the domain transaction, treating Redis only as a fast coordination lock and cache.
**Rationale:** Guarantees durability and prevents dual-write anomalies between DB commits and SQS publishes.

## ADR-006: Versioned Product List Cache Keys

**Decision:** Include a Redis integer counter (`products:version`) in product list cache keys and `INCR` it on mutations.
**Rationale:** Avoids expensive `SCAN`/`KEYS` invalidation commands in Redis while guaranteeing O(1) list cache invalidation.

## ADR-007: Native S3 State Locking in Terraform

**Decision:** Use Terraform `>= 1.10` S3 backend `use_lockfile = true`.
**Rationale:** Eliminates the need to provision and manage a separate DynamoDB lock table.

## ADR-008: GitHub Actions OIDC for AWS Deployment

**Decision:** Use `aws-actions/configure-aws-credentials` with `id-token: write` rather than IAM access keys.
**Rationale:** Eliminates long-lived credentials in GitHub secrets and supports per-environment least-privilege roles.
