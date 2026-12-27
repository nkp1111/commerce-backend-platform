# Security Guide

## Authentication & Sessions

- **Password hashing**: Argon2id (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`). Login uses a dummy hash verification when the email does not exist to equalize timing.
- **Access tokens**: Short-lived (`15m`) HS256 JWTs validated with strict `issuer`, `audience`, and `algorithms: ["HS256"]`.
- **Refresh tokens**: 256-bit random opaque strings; only SHA-256 hashes are stored in PostgreSQL. Rotation executes via conditional `UPDATE ... WHERE revokedAt IS NULL` inside a transaction. Any reuse of a revoked token revokes the entire token family.
- **Cookies & CSRF**: Refresh cookies are `HttpOnly`, `Secure` in production, and scoped to `path: /api/v1/auth`. Set `CSRF_ENABLED=true` for browser SPA cookie deployments to enforce double-submit `X-CSRF-Token` validation.

## Authorization

- `authenticate` enforces valid Bearer JWTs.
- `authorize("ADMIN")` gates administrative routes.
- `assertOwnerOrAdmin(actor, ownerId)` prevents IDOR across users, orders, payments, and files.

## Data & Transport Protection

- Helmet sets secure HTTP headers; CORS uses an explicit origin allowlist.
- Body size limited by `BODY_SIZE_LIMIT` (default `1mb`).
- Raw SQL is avoided; all database access uses Prisma parameterized queries.
- Production startup rejects insecure default `JWT_ACCESS_SECRET` / `PAYMENT_WEBHOOK_SECRET` values.
- Error handler suppresses stack traces and internal database errors in production responses.
- Pino logger redacts `authorization`, `cookie`, `password`, `passwordHash`, `accessToken`, `refreshToken`, `secret`, `cardNumber`, and `cvv`.

## Cloud & Supply Chain Security

- RDS PostgreSQL and ElastiCache Redis reside in isolated private subnets with zero public access.
- S3 uploads bucket enforces `BlockPublicAccess`, versioning, and AES-256 encryption.
- ECS task role grants least-privilege access only to the app's S3 prefix and SQS queues.
- GitHub Actions deploys via AWS OIDC (`id-token: write`) with no long-lived AWS access keys.
- Run `npm audit --omit=dev` regularly (also executed in CI).

## Replacing the Mock Payment Provider

Implement `PaymentProvider` (`src/modules/payments/payment-provider.interface.ts`) using your real provider's SDK (e.g. Stripe PaymentIntents or Razorpay Orders), verify webhooks with the provider's official signature utility against `req.rawBody`, and keep card details entirely on the provider's hosted elements.
