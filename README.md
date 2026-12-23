# Day 51 — Capstone Project Setup: Node.js, TypeScript & Express

## 1. Project Overview

### Project: Commerce Backend Platform

Build a production-oriented backend for a small e-commerce platform.

The application will support:

- User registration and authentication.
- User profile management.
- Product management.
- Order creation and order history.
- File uploads.
- Asynchronous order processing.
- Caching and rate limiting.
- Deployment to AWS.

The objective is to integrate the backend engineering concepts covered throughout the roadmap.

## 2. Technology Stack

| Area                | Technology          | Responsibility              |
| ------------------- | ------------------- | --------------------------- |
| Runtime             | Node.js             | Backend execution           |
| Language            | TypeScript          | Type safety                 |
| Framework           | Express.js          | HTTP API                    |
| Database            | PostgreSQL          | Persistent data             |
| Database access     | Prisma              | Queries and migrations      |
| Cache               | Redis               | Caching and rate limiting   |
| Validation          | Zod                 | Request validation          |
| Testing             | Node.js test runner | Automated tests             |
| HTTP testing        | Supertest           | API testing                 |
| Containers          | Docker              | Application packaging       |
| Local orchestration | Docker Compose      | Local dependencies          |
| File storage        | AWS S3              | File storage                |
| Messaging           | AWS SQS             | Asynchronous processing     |
| Compute             | AWS ECS Fargate     | Application deployment      |
| Infrastructure      | Terraform           | Infrastructure provisioning |
| CI/CD               | GitHub Actions      | Automated deployment        |
| Monitoring          | CloudWatch          | Logs and metrics            |

## 3. High-Level Architecture

```text
                     Client
                       |
                       v
                  Express API
                       |
          +------------+------------+
          |            |            |
          v            v            v
      PostgreSQL     Redis          S3
      (Database)    (Cache)       (Files)
          |
          v
        Orders
          |
          v
         SQS
          |
          v
   Background Worker
          |
          v
    Order Processing

Infrastructure:
Terraform + AWS

CI/CD:
GitHub Actions

Monitoring:
CloudWatch
```

This is the intended architecture. We will implement it incrementally.

## 4. Project Structure

Start with this structure:

```text
commerce-backend/
│
├── src/
│   ├── app.ts
│   ├── server.ts
│   │
│   ├── config/
│   │   ├── env.ts
│   │   └── index.ts
│   │
│   ├── database/
│   │   └── prisma.ts
│   │
│   ├── redis/
│   │   └── redis.ts
│   │
│   ├── middleware/
│   │
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── products/
│   │   ├── orders/
│   │   ├── files/
│   │   └── notifications/
│   │
│   ├── common/
│   │   ├── errors/
│   │   ├── utils/
│   │   └── types/
│   │
│   └── health/
│       ├── health.controller.ts
│       └── health.service.ts
│
├── prisma/
│   └── schema.prisma
│
├── tests/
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
├── tsconfig.json
└── README.md
```

Do not create empty files just to fill the structure. Create the initial directories and add files as functionality is implemented.

## 5. Initialize the Project

Create the project:

```bash
mkdir commerce-backend
cd commerce-backend

npm init -y
```

Install application dependencies:

```bash
npm install express dotenv zod
npm install @prisma/client
npm install redis
```

Install development dependencies:

```bash
npm install -D typescript tsx
npm install -D @types/node @types/express
npm install -D prisma
npm install -D eslint prettier
npm install -D supertest @types/supertest
```

Initialize TypeScript:

```bash
npx tsc --init
```

Configure a strict TypeScript setup. Important options include:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rootDir": "./src",
    "outDir": "./dist",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*.ts"]
}
```

Use consistent Node.js module conventions throughout the project. With NodeNext, make sure relative imports follow the emitted JavaScript module conventions.

## 6. Configure Package Scripts

Add scripts similar to:

```json
{
  "scripts": {
    "dev": "tsx watch src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "lint": "eslint .",
    "format": "prettier --write .",
    "test": "node --test"
  }
}
```

The exact ESLint configuration depends on the version and configuration format you install.

## 7. Environment Configuration

Create `.env.example`:

```env
NODE_ENV=development
PORT=3000

DATABASE_URL=postgresql://app:app_password@localhost:5432/commerce

REDIS_URL=redis://localhost:6379
```

Create a local `.env` using these development values.

Add `.env` to `.gitignore`.

### Validate environment variables

Create `src/config/env.ts`:

```typescript
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1),

  REDIS_URL: z.string().min(1),
});

export const env = envSchema.parse(process.env);
```

Why validate configuration?

- Detect missing values during startup.
- Avoid unexpected runtime failures.
- Keep configuration rules in one place.
- Make deployment configuration easier to troubleshoot.

Never commit real production secrets.

## 8. Create the Express Application

Create `src/app.ts`:

```typescript
import express from "express";

const app = express();

app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    message: "Commerce Backend API",
  });
});

export default app;
```

Create `src/server.ts`:

```typescript
import app from "./app.js";
import { env } from "./config/env.js";

const server = app.listen(env.PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`${signal} received. Shutting down...`);

  server.close(() => {
    console.log("HTTP server closed");
    process.exit(0);
  });
}

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
```

This is an initial lifecycle implementation. In later modules, we will extend shutdown to close PostgreSQL, Redis and background workers before exiting.

## 9. Configure PostgreSQL with Docker Compose

Create `docker-compose.yml`:

```yaml
services:
  postgres:
    image: postgres:17
    container_name: commerce-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: app_password
      POSTGRES_DB: commerce
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d commerce"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7
    container_name: commerce-redis
    restart: unless-stopped
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  postgres_data:
  redis_data:
```

These are local development settings, not production credentials or production service configurations.

Start services:

```bash
docker compose up -d
```

Verify:

```bash
docker compose ps

docker compose logs postgres
docker compose logs redis
```

Test PostgreSQL:

```bash
docker compose exec postgres \
  psql -U app -d commerce
```

Test Redis:

```bash
docker compose exec redis redis-cli ping
```

Expected Redis response:

```text
PONG
```

## 10. Initialize Prisma

Initialize Prisma:

```bash
npx prisma init
```

Configure Prisma using the version-specific generated project setup.

The database connection should use the `DATABASE_URL` environment variable.

We will define the actual application models and create migrations in the next database-focused lesson.

Important:

- Prisma schema describes the database model.
- Prisma migrations track database schema changes.
- Prisma Client provides typed database operations.
- Do not use `db push` as a replacement for a proper migration workflow in production.

## 11. Connect Redis

Create `src/redis/redis.ts`:

```typescript
import { createClient } from "redis";
import { env } from "../config/env.js";

export const redisClient = createClient({
  url: env.REDIS_URL,
});

redisClient.on("error", (error) => {
  console.error("Redis connection error:", error);
});
```

For now, establish the connection from the application startup lifecycle:

```typescript
import { redisClient } from "./redis/redis.js";

await redisClient.connect();
```

Do not leave this as an unhandled connection attempt. In the next implementation step, centralize startup and shutdown so the application can handle Redis connection failures and close connections correctly.

## 12. Add a Basic Health Endpoint

Add to `src/app.ts`:

```typescript
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});
```

Test:

```bash
curl http://localhost:3000/health
```

Expected response:

```json
{
  "status": "ok",
  "timestamp": "..."
}
```

This first endpoint checks whether the HTTP application is responding. It does not yet prove that PostgreSQL and Redis are healthy.

We will implement dependency-aware readiness checks after database and Redis lifecycle integration.

## 13. Add Git Configuration

Create `.gitignore`:

```gitignore
node_modules/
dist/

.env
.env.*

!.env.example

coverage/
*.log

.DS_Store
```

Initialize Git:

```bash
git init

git add .
git commit -m "chore: initialize commerce backend project"
```

Push the project to the GitHub repository.

## 14. Testing the Initial Foundation

Verify the following:

### Application

- Application starts successfully.
- Root endpoint responds.
- Health endpoint responds.
- Invalid environment configuration prevents startup.

### PostgreSQL

- Container starts.
- Database accepts connections.
- Persistent volume is created.

### Redis

- Redis container starts.
- `PING` returns `PONG`.
- Application can establish a connection.

### Project

- TypeScript build works.
- Environment files are ignored by Git.
- README includes local setup instructions.

## 15. Deliverables

- [ ] GitHub repository created.
- [ ] Node.js + TypeScript initialized.
- [ ] Express application created.
- [ ] Project structure established.
- [ ] Environment validation added.
- [ ] Docker Compose configured.
- [ ] PostgreSQL running locally.
- [ ] Redis running locally.
- [ ] Prisma initialized.
- [ ] Basic health endpoint working.
- [ ] Git configuration completed.
- [ ] Initial README prepared.
- [ ] Initial commit pushed.

## 16. Reflection

**What did I implement independently?**

**What required documentation or assistance?**

**What errors did I encounter?**

**Can I explain the application startup flow?**

**Can I explain the difference between app.ts and server.ts?**

**Confidence:** __/5

---

## Next Module

**Day 52 — Backend Foundation: Application Architecture, Database Integration & Error Handling**

We will implement:

- Clean Express application structure.
- PostgreSQL and Prisma integration.
- Database connection lifecycle.
- Repository and service separation.
- Centralized error handling.
- Request validation.
- Graceful shutdown.
- Proper readiness and liveness checks.
