output "alb_dns_name" {
  value = module.ecs.alb_dns_name
}

output "ecr_repository_url" {
  value = module.data.ecr_repository_url
}

output "ecs_cluster_name" {
  value = module.ecs.cluster_name
}

output "s3_bucket_name" {
  value = module.data.s3_bucket_name
}

output "sqs_order_events_url" {
  value = module.data.sqs_order_events_url
}

output "rds_endpoint" {
  value = module.data.rds_endpoint
}

output "redis_primary_endpoint" {
  value = module.data.redis_primary_endpoint
}
