# Day 51 — Integrated Backend Engineering Capstone: Architecture & Project Setup

## 1. Project Overview

### Project name: Commerce Backend Platform

Build a production-oriented backend for a small e-commerce platform.

The application will allow users to:

- Register and authenticate.
- Manage their profiles.
- Browse products.
- Create and manage orders.
- Upload files.
- View order history.
- Receive asynchronous order notifications.
- Access protected resources.

The goal is not to build a large e-commerce business. The goal is to implement realistic backend engineering patterns.

## 2. Technology Stack

| Area                | Technology                     | Responsibility                                    |
| ------------------- | ------------------------------ | ------------------------------------------------- |
| Runtime             | Node.js                        | Backend execution                                 |
| Language            | TypeScript                     | Type safety                                       |
| Framework           | NestJS                         | Application structure                             |
| Database            | PostgreSQL                     | Persistent application data                       |
| Cache               | Redis                          | Caching, rate limiting and idempotency assistance |
| ORM / Query         | Prisma or SQL repository layer | Database access                                   |
| Validation          | Zod or class-validator         | Request validation                                |
| Testing             | Jest or Node test runner       | Automated testing                                 |
| Containers          | Docker                         | Application packaging                             |
| Local orchestration | Docker Compose                 | Local services                                    |
| File storage        | AWS S3                         | File storage                                      |
| Messaging           | AWS SQS                        | Asynchronous processing                           |
| Event routing       | EventBridge                    | Event distribution                                |
| Compute             | AWS ECS Fargate                | Application deployment                            |
| API entry           | Application Load Balancer      | HTTP traffic routing                              |
| Infrastructure      | Terraform                      | Infrastructure provisioning                       |
| CI/CD               | GitHub Actions                 | Automated build and deployment                    |
| Monitoring          | CloudWatch                     | Logs and metrics                                  |

Use one consistent database-access approach throughout the project. Do not mix Prisma and raw SQL arbitrarily. Use raw SQL where it offers a clear advantage, such as specific locking or performance-sensitive operations.

## 3. High-Level Architecture

```text
                   Client
                     |
                     v
              Application Load
                 Balancer
                     |
                     v
                NestJS API
                ECS Fargate
                     |
          +----------+----------+
          |          |          |
          v          v          v
      PostgreSQL   Redis       S3
       (RDS)    (ElastiCache)  Files
          |
          v
     Persistent Data

                NestJS API
                     |
                     v
                    SQS
                     |
                     v
              Background Worker
                 (ECS/Lambda)
                     |
          +----------+----------+
          |                     |
          v                     v
       Database             EventBridge
                                |
                                v
                         Other Consumers

      Terraform provisions infrastructure

      GitHub Actions handles CI/CD

      CloudWatch collects logs and metrics
```

This is the target architecture, not something we will deploy all at once. We will build it incrementally.

## 4. Core Application Modules

Organize the backend into the following modules.

### Authentication Module

Responsibilities:

- User registration.
- Login.
- Password hashing.
- Access token generation.
- Refresh token handling.
- Authentication guards.
- Authorization basics.

### Users Module

Responsibilities:

- Get user profile.
- Update profile.
- Delete account.
- User-related database operations.

### Products Module

Responsibilities:

- Create products.
- List products.
- Get product details.
- Update products.
- Delete products.
- Search and pagination.

### Orders Module

Responsibilities:

- Create orders.
- Get order details.
- List user orders.
- Update order status.
- Prevent duplicate order creation.
- Maintain order consistency.

### Files Module

Responsibilities:

- Upload files.
- Store file metadata.
- Generate presigned URLs.
- Delete files.
- Validate file type and size.

### Notifications Module

Responsibilities:

- Process asynchronous messages.
- Send order notifications.
- Retry failed processing.
- Handle dead-letter messages.

## 5. Suggested Project Structure

```text
commerce-backend/
│
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   │
│   ├── common/
│   │   ├── filters/
│   │   ├── guards/
│   │   ├── interceptors/
│   │   ├── decorators/
│   │   └── utils/
│   │
│   ├── config/
│   │   ├── configuration.ts
│   │   └── validation.ts
│   │
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── products/
│   │   ├── orders/
│   │   ├── files/
│   │   └── notifications/
│   │
│   ├── database/
│   │   ├── database.module.ts
│   │   └── database.service.ts
│   │
│   └── infrastructure/
│       ├── redis/
│       ├── queue/
│       └── storage/
│
├── prisma/
│   └── schema.prisma
│
├── test/
│   ├── unit/
│   └── integration/
│
├── docker/
│
├── infrastructure/
│   └── terraform/
│
├── .github/
│   └── workflows/
│
├── docker-compose.yml
├── Dockerfile
├── .dockerignore
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Keep modules cohesive. Avoid introducing unnecessary abstractions before there is a real need.

## 6. Initial Database Design

Start with these tables:

### users

| Column        | Type      | Notes           |
| ------------- | --------- | --------------- |
| id            | UUID      | Primary key     |
| email         | VARCHAR   | Unique          |
| password_hash | VARCHAR   | Hashed password |
| name          | VARCHAR   | User name       |
| created_at    | TIMESTAMP | Creation time   |
| updated_at    | TIMESTAMP | Last update     |

### products

| Column      | Type      | Notes                |
| ----------- | --------- | -------------------- |
| id          | UUID      | Primary key          |
| name        | VARCHAR   | Product name         |
| description | TEXT      | Optional description |
| price       | NUMERIC   | Monetary value       |
| stock       | INTEGER   | Available stock      |
| created_at  | TIMESTAMP | Creation time        |
| updated_at  | TIMESTAMP | Last update          |

### orders

| Column          | Type      | Notes                        |
| --------------- | --------- | ---------------------------- |
| id              | UUID      | Primary key                  |
| user_id         | UUID      | Foreign key                  |
| status          | VARCHAR   | Order status                 |
| total_amount    | NUMERIC   | Order total                  |
| idempotency_key | VARCHAR   | Duplicate-request protection |
| created_at      | TIMESTAMP | Creation time                |

### order_items

| Column     | Type    | Notes            |
| ---------- | ------- | ---------------- |
| id         | UUID    | Primary key      |
| order_id   | UUID    | Foreign key      |
| product_id | UUID    | Foreign key      |
| quantity   | INTEGER | Ordered quantity |
| unit_price | NUMERIC | Price snapshot   |

Important design decisions:

- Use foreign keys.
- Add appropriate indexes.
- Store monetary values using `NUMERIC`, not floating-point types.
- Store product price at order time in `order_items`.
- Prevent invalid stock values using database constraints.
- Enforce idempotency with a suitable unique constraint.
- Use transactions when creating orders and changing stock.

## 7. Local Development Architecture

Use Docker Compose for local dependencies.

Initial services:

```text
NestJS API
PostgreSQL
Redis
```

The application should connect to services using their Compose service names.

Example local connection values:

```env
NODE_ENV=development

PORT=3000

DATABASE_URL=postgresql://app:app_password@postgres:5432/commerce

REDIS_URL=redis://redis:6379

AWS_REGION=ap-south-1
S3_BUCKET_NAME=commerce-local-files
```

These are development examples only. Never commit real production credentials.

## 8. Engineering Standards

Apply these standards throughout the project.

### Application design

- Keep controllers thin.
- Put business logic in services.
- Keep persistence logic in repositories or a well-defined data-access layer.
- Validate incoming data.
- Use consistent error responses.
- Avoid leaking internal errors to clients.

### Database

- Use migrations.
- Use transactions for multi-step business operations.
- Add database constraints.
- Avoid unnecessary queries.
- Use pagination for collection endpoints.

### Redis

- Use TTLs for cache entries.
- Define cache invalidation rules.
- Treat PostgreSQL as the source of truth.
- Consider Redis failure behavior for every feature.

### Security

- Hash passwords securely.
- Never log passwords or tokens.
- Validate and limit uploads.
- Apply authentication and authorization.
- Use environment-based configuration.
- Follow least privilege.

### Testing

- Unit test business logic.
- Integration test database operations.
- Test important HTTP behavior.
- Include failure scenarios.
- Test concurrency-sensitive operations.

### Operations

- Provide a health endpoint.
- Use structured logs.
- Handle graceful shutdown.
- Keep application configuration external.
- Make the container run as a non-root user.

## 9. Day 51 Practical Tasks

### Task A — Create the repository

Create a new GitHub repository named:

`commerce-backend`

Initialize the Node.js TypeScript NestJS project.

### Task B — Configure the project

- Configure TypeScript.
- Configure ESLint and formatting.
- Configure environment variables.
- Add `.env.example`.
- Configure application startup.
- Add a health endpoint.

### Task C — Prepare the infrastructure locally

Create Docker Compose services for:

- PostgreSQL.
- Redis.

Confirm that the NestJS application can connect to both services.

### Task D — Prepare project documentation

Create a root README containing:

- Project description.
- Technology stack.
- Architecture overview.
- Local setup instructions.
- Environment configuration.
- Available scripts.
- Testing commands.

### Task E — Verify the foundation

Confirm:

- The application starts.
- The health endpoint responds.
- PostgreSQL is reachable.
- Redis is reachable.
- Environment validation works.
- The application shuts down cleanly.

## 10. Suggested Scripts

Your `package.json` should eventually expose scripts similar to:

```json
{
  "scripts": {
    "start:dev": "nest start --watch",
    "build": "nest build",
    "start:prod": "node dist/main.js",
    "lint": "eslint .",
    "test": "jest",
    "test:e2e": "jest --config ./test/jest-e2e.json"
  }
}
```

Adapt the scripts to the actual testing and linting configuration you choose.

## 11. Deliverables

- [ ] GitHub repository created.
- [ ] NestJS TypeScript project initialized.
- [ ] Project folder structure prepared.
- [ ] Docker Compose configured.
- [ ] PostgreSQL connection verified.
- [ ] Redis connection verified.
- [ ] Health endpoint implemented.
- [ ] Environment validation implemented.
- [ ] Root README created.
- [ ] Initial commit pushed to GitHub.

## 12. Reflection

**What did I implement independently?**

**What required documentation or assistance?**

**What errors did I encounter?**

**Can I explain the architecture and responsibilities of each component?**

**Confidence:** \_\_/5

---

## Next Module

**Day 52 — Backend Foundation: NestJS Application Structure, Configuration and Database Integration**

We will establish the application foundation properly, including configuration, dependency injection, database integration, module boundaries and error handling.
