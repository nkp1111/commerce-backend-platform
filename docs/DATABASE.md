# Database Design

PostgreSQL 17 is the durable system of record, accessed via Prisma 7 with `@prisma/adapter-pg` and a bounded `pg.Pool` (`DATABASE_POOL_MAX`).

## Tables & Relationships

| Table                  | Purpose                                                               | Key Constraints / Indexes                                                                                      |
| ---------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `users`                | Accounts, Argon2id hashes, roles, soft deactivation                   | `UNIQUE(email)`, `INDEX(role, is_active)`, `INDEX(created_at)`                                                 |
| `RefreshToken`         | Hashed opaque refresh tokens with family tracking                     | `UNIQUE(tokenHash)`, `INDEX(user_id)`, `INDEX(familyId)`, `INDEX(expiresAt)`, `ON DELETE CASCADE` from `users` |
| `categories`           | Product taxonomy (optional hierarchy via `parent_id`)                 | `UNIQUE(slug)`, `ON DELETE RESTRICT` from products                                                             |
| `products`             | Catalog items with `Decimal(12,2)` price & soft delete                | `UNIQUE(slug)`, `UNIQUE(sku)`, `CHECK(stock >= 0)`, `CHECK(price >= 0)`                                        |
| `carts` / `cart_items` | Per-user shopping cart                                                | `UNIQUE(user_id)` on `carts`, `UNIQUE(cart_id, product_id)`, `CHECK(quantity > 0)`                             |
| `orders`               | Order headers & totals snapshot                                       | `UNIQUE(order_number)`, `UNIQUE(user_id, idempotency_key)`, `INDEX(status, created_at)`                        |
| `order_items`          | Snapshotted `product_name`, `product_sku`, `unit_price`, `line_total` | `CHECK(quantity > 0)`, `ON DELETE CASCADE` from `orders`, `RESTRICT` from `products`                           |
| `payments`             | Provider-agnostic payment intents                                     | `UNIQUE(provider_payment_id)`, `UNIQUE(user_id, idempotency_key)`, `CHECK(amount > 0)`                         |
| `idempotency_records`  | Durable idempotency ledger                                            | `UNIQUE(user_id, operation, key)`, `INDEX(expires_at)`                                                         |
| `outbox_events`        | Transactional outbox for SQS relay                                    | `INDEX(status, next_attempt_at)`, `INDEX(aggregate_type, aggregate_id)`                                        |
| `processed_messages`   | Consumer idempotency ledger (SQS & webhooks)                          | `UNIQUE(message_id, consumer)`                                                                                 |
| `files`                | Private S3 object metadata (never file bytes)                         | `UNIQUE(object_key)`, `CHECK(size_bytes > 0)`, `INDEX(owner_id, status)`                                       |
| `notifications`        | Durable email delivery audit log                                      | `UNIQUE(event_id)`, `INDEX(user_id, created_at)`                                                               |

## Deletion Strategy

- **Categories → Products**: `ON DELETE RESTRICT` prevents orphaned products; deleting a non-empty category requires `reassignToCategoryId`.
- **Products**: Soft-deleted (`deleted_at` set, `status = ARCHIVED`) so historical `order_items` remain intact.
- **Users**: Deactivated via `is_active = false` + session revocation to preserve financial order history (`orders.user_id` uses `RESTRICT`).
- **Carts / RefreshTokens / Files**: `ON DELETE CASCADE` when a user row is explicitly removed.

## Monetary Arithmetic

All prices, subtotals, taxes, and payment amounts use PostgreSQL `DECIMAL(12, 2)`. Application code performs arithmetic exclusively in `BigInt` minor units (`src/common/utils/money.ts`) — never IEEE-754 floating-point math.

## Migrations & Seeding

```bash
npm run prisma:generate
npm run prisma:migrate       # deploy existing migrations
npm run prisma:migrate:dev   # create a new migration locally
npm run prisma:seed          # idempotent upsert seed
```
