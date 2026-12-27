# Commerce Backend Platform

A production-minded, modular e-commerce backend built with **Node.js**, **TypeScript**, **Express 5**, **Prisma 7**, **PostgreSQL**, **Redis**, **AWS S3**, **AWS SQS**, **Docker**, **Terraform**, and **GitHub Actions**.

## Features

- **Authentication & Authorization**: Argon2id password hashing, short-lived JWT access tokens (HS256, issuer/audience/expiry validation), opaque SHA-256-hashed refresh tokens with atomic rotation, token-family tracking and reuse detection, optional HttpOnly cookies + double-submit CSRF protection, Customer/Admin RBAC, and resource ownership enforcement.
- **Users**: Self-service profile, password change (revokes all active sessions), deactivation, and Admin user listing with filtering, search, sorting, and pagination.
- **Catalog (Categories & Products)**: Full CRUD, soft deletion for products, safe category deletion with optional product reassignment, search/filter/sort/pagination, and Redis cache-aside with version-based list invalidation, negative caching, and stampede protection.
- **Shopping Cart**: Authenticated persistent cart, stock validation, and authoritative PostgreSQL pricing (client prices are never trusted).
- **Orders & Idempotency**: Transactional order creation from cart, atomic conditional stock decrements preventing overselling under concurrent requests, price/name snapshots, strict state machine validation, stock restoration on cancel, and durable PostgreSQL-backed `Idempotency-Key` enforcement (Redis assists as a fast lock).
- **Payments**: Provider-agnostic payment interface with a development HMAC-SHA256-signed mock provider, idempotent webhook handling via `processed_messages`, and atomic order/payment state transitions.
- **File Uploads (AWS S3)**: Private bucket design, presigned upload/download URLs, MIME/size validation, safe object keys, ownership checks, orphan cleanup, and LocalStack compatibility.
- **Event-Driven Workers (AWS SQS)**: Transactional outbox table written atomically inside domain transactions, outbox relay worker with exponential backoff, SQS notification consumer with idempotent `processed_messages`, DLQ redrive policy, and console dev email adapter.
- **Observability**: Pino structured JSON logs with secret redaction, request correlation IDs (`X-Request-Id`), in-process latency (p50/p95/p99)/cache/queue/order metrics at `/metrics`, and `/health/live` + `/health/ready` probes.
- **Infrastructure & CI/CD**: Multi-stage non-root Dockerfile, Docker Compose with Postgres 17 + Redis 7 + LocalStack, modular Terraform (VPC, RDS, ElastiCache, S3, SQS+DLQ, ECR, ECS Fargate, ALB, CloudWatch, Secrets Manager) for `dev`/`prod`, and GitHub Actions CI + OIDC ECS deployment.

## Technology Stack

| Layer              | Technology                                                                   |
| ------------------ | ---------------------------------------------------------------------------- |
| Runtime            | Node.js 22+ (ESM, `"type": "module"`)                                        |
| Language           | TypeScript 6.x (strict, `NodeNext`)                                          |
| HTTP Framework     | Express 5.3                                                                  |
| ORM & Database     | Prisma 7.10 (`@prisma/adapter-pg`) + PostgreSQL 17                           |
| Cache & Rate Limit | Redis 7 (`redis` v6)                                                         |
| Validation         | Zod 4                                                                        |
| Auth & Crypto      | Argon2id (`argon2`) + JWT (`jsonwebtoken`) + Node `crypto`                   |
| Logging            | Pino 10 (`pino-pretty` in development)                                       |
| AWS SDK v3         | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/client-sqs` |
| API Docs           | OpenAPI 3.1 + Swagger UI (`/api/docs`)                                       |
| Testing            | Node.js built-in test runner (`node --test`) + Supertest                     |
| Containers & IaC   | Docker, Docker Compose, Terraform (`>= 1.10`, S3 `use_lockfile`)             |
| CI/CD              | GitHub Actions with AWS OIDC                                                 |

## Project Structure

```text
commerce-backend-platform/
├── src/
│   ├── app.ts                      # Express app wiring & middleware pipeline
│   ├── server.ts                   # HTTP bootstrap & graceful shutdown
│   ├── config/                     # Env validation, Pino logger, metrics, OpenAPI spec
│   ├── database/                   # pg Pool, Prisma 7 adapter, connect/disconnect
│   ├── redis/                      # Redis client, cache-aside, locks, Pub/Sub
│   ├── middleware/                 # Auth, RBAC, CSRF, rate limit, validation, errors
│   ├── common/                     # AppError, integer money utils, idempotency, response helpers
│   ├── health/                     # /health/live, /health/ready, /metrics
│   ├── routes/                     # /api/v1 router aggregator
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── categories/
│   │   ├── products/
│   │   ├── carts/
│   │   ├── orders/
│   │   ├── payments/
│   │   ├── files/
│   │   └── notifications/
│   ├── workers/                    # SQS client, outbox relay, notification consumer
│   └── types/                      # Express Request augmentation
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
├── tests/
│   ├── unit/
│   ├── integration/
│   └── helpers/
├── docker/localstack-init/
├── infrastructure/terraform/
│   ├── modules/{network,data,ecs}/
│   └── environments/{dev,prod}/
├── .github/workflows/
│   ├── ci.yml
│   └── deploy.yml
├── docs/
├── Dockerfile
├── docker-compose.yml
└── .env.example
```

## Quick Start (Local Development)

### 1. Prerequisites

- Node.js 22+
- Docker Desktop (for PostgreSQL, Redis, and LocalStack)

### 2. Configure Environment

```bash
cp .env.example .env
# Update JWT_ACCESS_SECRET, PAYMENT_WEBHOOK_SECRET, and COOKIE_SECRET with strong random strings
```

### 3. Install Dependencies & Generate Prisma Client

```bash
npm install
npm run prisma:generate
```

### 4. Start Backing Services

```bash
docker compose up -d postgres redis localstack
```

### 5. Run Migrations & Seed

```bash
npm run prisma:migrate
npm run prisma:seed
```

Default seeded accounts (override via `SEED_ADMIN_PASSWORD` / `SEED_CUSTOMER_PASSWORD`):

- Admin: `admin@commerce.local` / `AdminPass123456!`
- Customer: `alice@commerce.local` / `CustomerPass123456!`

### 6. Run API & Worker

```bash
npm run dev          # API on http://localhost:3000 (Swagger at /api/docs)
npm run dev:worker   # Outbox relay & SQS notification consumer
```

### 7. Full Stack via Docker Compose

```bash
# Run migrations & seed from the host (the slim runtime image omits devDeps prisma/tsx)
docker compose up --build -d
npm run prisma:migrate
npm run prisma:seed
docker compose logs -f api worker
```

Stop & clean up:

```bash
docker compose down -v
```

## Testing

```bash
npm run typecheck          # TypeScript compiler check
npm run lint               # ESLint
npm run format:check       # Prettier check
npm run test:unit          # Unit tests (no DB/Redis required)
npm run test:integration   # Integration tests (requires PostgreSQL + Redis)
npm run test:all           # Both suites
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [Security Checklist](docs/SECURITY.md)
- [AWS Deployment & Terraform](docs/DEPLOYMENT.md)
- [Testing Guide](docs/TESTING.md)
- [Architecture Decision Records](docs/DECISIONS.md)

## Security Checklist

- [x] Helmet security headers & strict CORS allowlist
- [x] Zod validation for body, query, and path parameters
- [x] Argon2id password hashing with timing-equalized login failure path
- [x] JWT issuer, audience, expiry, and HS256 algorithm enforcement
- [x] Refresh token SHA-256 hashing, rotation, and family reuse revocation
- [x] HttpOnly/Secure/SameSite cookies + optional double-submit CSRF protection
- [x] Redis-backed atomic rate limiting (login fails closed; general API fails open)
- [x] Parameterized Prisma operations (no raw string-interpolated SQL)
- [x] Integer minor-unit monetary arithmetic (never float math)
- [x] Private S3 bucket, presigned URLs, MIME/size validation, safe object keys
- [x] HMAC-SHA256 webhook verification with `timingSafeEqual`
- [x] Pino redaction of tokens, passwords, cookies, and card fields
- [x] Request body size limits & sanitized production error responses
- [x] Non-root container user & least-privilege IAM task roles
- [x] Private RDS & ElastiCache networking (no public access)
- [x] Secrets Manager integration & GitHub Actions OIDC (no static AWS keys)

## AWS Deployment Status

> **Note:** Terraform templates and GitHub Actions workflows are provided and ready for deployment, but **no real AWS resources have been provisioned** by this repository setup. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for cost estimates, bootstrap steps, apply, and destroy instructions.
