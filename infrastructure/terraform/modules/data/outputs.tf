output "ecr_repository_url" {
  value = aws_ecr_repository.app.repository_url
}

output "ecr_repository_name" {
  value = aws_ecr_repository.app.name
}

output "s3_bucket_name" {
  value = aws_s3_bucket.uploads.id
}

output "s3_bucket_arn" {
  value = aws_s3_bucket.uploads.arn
}

output "sqs_order_events_url" {
  value = aws_sqs_queue.order_events.url
}

output "sqs_order_events_arn" {
  value = aws_sqs_queue.order_events.arn
}

output "sqs_order_events_dlq_url" {
  value = aws_sqs_queue.order_events_dlq.url
}

output "sqs_order_events_dlq_arn" {
  value = aws_sqs_queue.order_events_dlq.arn
}

output "sqs_order_events_dlq_name" {
  value = aws_sqs_queue.order_events_dlq.name
}

output "rds_endpoint" {
  value = aws_db_instance.postgres.endpoint
}

output "rds_master_secret_arn" {
  value = aws_db_instance.postgres.master_user_secret[0].secret_arn
}

output "redis_primary_endpoint" {
  value = aws_elasticache_replication_group.redis.primary_endpoint_address
}

output "app_secrets_arn" {
  value = aws_secretsmanager_secret.app_secrets.arn
}
