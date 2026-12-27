# AWS Deployment & Terraform Guide

> **Disclaimer:** Terraform code is included and structured for deployment, but has **not** been applied to any live AWS account by this project setup.

## Target Architecture

- **ALB** in public subnets terminates HTTPS and forwards `/api/v1` to **ECS Fargate API tasks** in private app subnets (health probe: `/health/ready`).
- **ECS Fargate Worker tasks** run `node dist/workers/index.js` in private app subnets, relaying `outbox_events` to **SQS** and consuming notifications with a **DLQ**.
- **RDS PostgreSQL 17** and **ElastiCache Redis 7** live in isolated private data subnets accessible only from ECS task security groups.
- **S3** private bucket stores uploads via presigned URLs.
- **Secrets Manager** supplies `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `PAYMENT_WEBHOOK_SECRET`, and `COOKIE_SECRET`.
- **CloudWatch** stores container logs and hosts alarms for SQS DLQ depth and ALB 5xx spikes.

## Approximate Monthly Cost (us-east-1, Cost-Conscious Defaults)

| Resource                                          | Dev (single-AZ) | Prod (multi-AZ) |
| ------------------------------------------------- | --------------- | --------------- |
| ECS Fargate (API + Worker)                        | ~\$18           | ~\$55           |
| ALB                                               | ~\$18           | ~\$18           |
| NAT Gateway (1 dev / 2 prod)                      | ~\$33           | ~\$66           |
| RDS Postgres (`t4g.micro` / `t4g.small` Multi-AZ) | ~\$15           | ~\$60           |
| ElastiCache Redis (`t4g.micro` / 2x `t4g.small`)  | ~\$12           | ~\$50           |
| S3, SQS, ECR, CloudWatch, Secrets                 | <\$5            | ~\$10           |

## Bootstrap & Apply

1. Create an S3 bucket for Terraform remote state (with versioning & encryption enabled).
2. Update `bucket` in `infrastructure/terraform/environments/dev/backend.tf` (native S3 locking via `use_lockfile = true` requires Terraform >= 1.10).
3. Initialize & inspect plan:

```bash
cd infrastructure/terraform/environments/dev
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform validate
terraform plan
```

4. Apply only when ready to incur AWS charges:

```bash
terraform apply
```

5. Populate the Secrets Manager JSON secret (`commerce-backend-dev/app-secrets`) with:
   - `DATABASE_URL` (use `postgresql://...?sslmode=require` for RDS)
   - `REDIS_URL` (use `rediss://` — TLS is enabled on ElastiCache via `transit_encryption_enabled = true`)
   - `JWT_ACCESS_SECRET` (min 32 random chars)
   - `PAYMENT_WEBHOOK_SECRET` (min 32 random chars)
   - `COOKIE_SECRET` (min 32 random chars)
6. Configure GitHub Environment variables (`AWS_REGION`, `ECR_REPOSITORY`, `ECS_CLUSTER`, `ECS_API_SERVICE`, `ECS_WORKER_SERVICE`, `ECS_API_TASK_FAMILY`, `ECS_WORKER_TASK_FAMILY`) and secret `AWS_DEPLOY_ROLE_ARN` (IAM role trusting GitHub OIDC for your repo).

## Cleanup / Destroy

```bash
cd infrastructure/terraform/environments/dev
terraform destroy
```

For production, `deletion_protection = true` is enabled on RDS — disable it deliberately before destroying.
