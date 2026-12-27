# API Reference

All versioned endpoints are served under `/api/v1`. Interactive Swagger UI is available at `/api/docs` (raw OpenAPI 3.1 JSON at `/api/docs.json`).

## Response Envelopes

Success:

```json
{
  "success": true,
  "data": {},
  "message": "Request completed successfully",
  "meta": {
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 42,
      "totalPages": 3,
      "hasNextPage": true,
      "hasPreviousPage": false
    }
  }
}
```

Error:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body",
    "details": []
  }
}
```

## Endpoints

### Health & Metrics

- `GET /health/live` — Process liveness
- `GET /health/ready` — Verifies PostgreSQL + Redis connectivity (`503` if degraded)
- `GET /metrics` — Service metrics snapshot

### Auth (`/api/v1/auth`)

- `POST /register` — Create customer account + emit `USER_REGISTERED` outbox event
- `POST /login` — Authenticate (rate-limited, fails closed if Redis down)
- `POST /refresh` — Atomic token rotation (cookie or body `refreshToken`)
- `POST /logout` — Revoke current refresh token family
- `POST /logout-all` — Revoke all sessions (auth required)

### Users (`/api/v1/users`, auth required)

- `GET /me`, `PATCH /me`, `POST /me/change-password`, `POST /me/deactivate`
- `GET /:id` — Owner or Admin
- `GET /`, `POST /:id/deactivate` — Admin only

### Categories (`/api/v1/categories`)

- `GET /`, `GET /:id` — Public
- `POST /`, `PATCH /:id`, `DELETE /:id?reassignToCategoryId=<uuid>` — Admin only

### Products (`/api/v1/products`)

- `GET /?search=&categoryId=&minPrice=&maxPrice=&sortBy=&sortOrder=&page=&limit=` — Public (cached)
- `GET /:id` — Public (cached, negative-cached on misses)
- `POST /`, `PATCH /:id`, `DELETE /:id` — Admin only (invalidates cache)

### Cart (`/api/v1/cart`, auth required)

- `GET /`, `DELETE /`
- `POST /items`, `PATCH /items/:productId`, `DELETE /items/:productId`

### Orders (`/api/v1/orders`, auth required)

- `POST /` — Create order from cart (requires `Idempotency-Key` header)
- `GET /` — Current user's orders
- `GET /admin` — All orders (Admin only)
- `GET /:id` — Owner or Admin
- `POST /:id/cancel` — Cancel eligible order and atomically restore stock
- `PATCH /:id/status` — Transition status (Admin only, validated state machine)

### Payments (`/api/v1/payments`)

- `POST /` — Initiate payment intent (auth + `Idempotency-Key` header)
- `GET /:id` — Owner or Admin
- `POST /webhook` — Signed webhook (`X-Webhook-Signature: <hex HMAC-SHA256>`)

### Files (`/api/v1/files`, auth required)

- `POST /` & `POST /upload-url` — Create metadata + presigned S3 PUT URL
- `GET /:id` — Get metadata (owner or Admin)
- `POST /:id/confirm` — Confirm object exists in S3 and mark `UPLOADED`
- `GET /:id/download-url` — Generate presigned S3 GET URL
- `DELETE /:id` — Delete object from S3 and mark deleted

### Notifications (`/api/v1/notifications`, auth required)

- `GET /` — Current user's notification delivery log
