# Architecture

## System Overview

The platform follows a modular, layered monolith for the API paired with a decoupled asynchronous worker process communicating via PostgreSQL (transactional outbox) and AWS SQS.

Each domain module isolates responsibilities into:

- `*.routes.ts` — Express routing, auth/RBAC, rate limits, Zod validation wiring
- `*.controller.ts` — HTTP request/response mapping only
- `*.service.ts` — Business rules, transactions, caching, state machines
- `*.repository.ts` — Prisma database queries
- `*.schema.ts` — Zod validation schemas and inferred types

## Request Pipeline

1. `helmet` security headers & `cors` allowlist
2. `requestIdMiddleware` (`X-Request-Id` correlation ID)
3. `requestLoggerMiddleware` (Pino structured JSON + latency metrics)
4. `express.json` with `BODY_SIZE_LIMIT` and `rawBody` capture for HMAC webhooks
5. `cookieParser`
6. Health & metrics (`/health/live`, `/health/ready`, `/metrics`) — unthrottled
7. OpenAPI / Swagger UI (`/api/docs`, `/api/docs.json`)
8. `/api/v1` with global Redis rate limiter
9. `notFoundMiddleware` and centralized `errorMiddleware`

## Event-Driven Order Workflow

```text
Customer POST /api/v1/orders (Idempotency-Key)
        │
        ▼
PostgreSQL Transaction
  ├── Claim IdempotencyRecord
  ├── Conditional atomic stock decrement (stock >= qty)
  ├── Create Order + OrderItem price/name snapshots
  ├── Clear CartItem rows
  ├── Insert OutboxEvent (PENDING)
  └── Complete IdempotencyRecord
        │
        ▼
OutboxRelayWorker (polls PENDING outbox_events)
        │  exponential backoff on failure
        ▼
AWS SQS (order-events) ──[after 3 failures]──► DLQ (order-events-dlq)
        │
        ▼
NotificationConsumerWorker (long polling, visibility timeout aware)
  ├── Check processed_messages (idempotency)
  ├── Dispatch email via EmailAdapter & persist Notification
  └── Record processed_messages & delete SQS message
```

## Redis Graceful Degradation Policy

| Operation               | Behavior when Redis is unavailable            | Rationale                                                 |
| ----------------------- | --------------------------------------------- | --------------------------------------------------------- |
| Product / Profile Cache | **Fail open** to PostgreSQL                   | Preserves availability; DB remains source of truth        |
| Global API Rate Limiter | **Fail open**                                 | Avoids taking down all traffic during brief cache blips   |
| Login Rate Limiter      | **Fail closed** (`503`)                       | Protects accounts against brute-force credential stuffing |
| Idempotency Lock        | **Fail open** to PostgreSQL unique constraint | DB `(userId, operation, key)` guarantees correctness      |
| Pub/Sub Events          | **Fail open** (skip publish)                  | Best-effort notification; durable events use Outbox + SQS |

## Observability & Distributed Tracing

- Structured JSON logs via Pino include `requestId`, `userId`, `method`, `path`, `statusCode`, and `durationMs`.
- `/metrics` reports uptime, HTTP request/error totals, rolling `p50`/`p95`/`p99` latency, DB query timing, Redis cache hit rate, queue publish/failure counts, and order creation success/failure counts.
- In AWS, OpenTelemetry SDK (or AWS X-Ray auto-instrumentation) should be initialized before `src/app.ts` to trace HTTP → Prisma → Redis → S3/SQS spans end-to-end.
