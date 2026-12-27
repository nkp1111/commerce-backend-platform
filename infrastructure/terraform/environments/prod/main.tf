module "network" {
  source = "../../modules/network"

  project_name       = var.project_name
  environment        = var.environment
  vpc_cidr           = "10.20.0.0/16"
  availability_zones = var.availability_zones
  enable_nat_gateway = true
  single_nat_gateway = false # multi-AZ HA for production
}

module "data" {
  source = "../../modules/data"

  project_name             = var.project_name
  environment              = var.environment
  private_data_subnet_ids  = module.network.private_data_subnet_ids
  rds_security_group_id    = module.network.rds_security_group_id
  redis_security_group_id  = module.network.redis_security_group_id
  db_instance_class        = "db.t4g.small"
  db_allocated_storage     = 50
  db_multi_az              = true
  redis_node_type          = "cache.t4g.small"
  redis_num_cache_clusters = 2
  deletion_protection      = true
}

module "ecs" {
  source = "../../modules/ecs"

  project_name                = var.project_name
  environment                 = var.environment
  aws_region                  = var.aws_region
  vpc_id                      = module.network.vpc_id
  public_subnet_ids           = module.network.public_subnet_ids
  private_app_subnet_ids      = module.network.private_app_subnet_ids
  alb_security_group_id       = module.network.alb_security_group_id
  ecs_tasks_security_group_id = module.network.ecs_tasks_security_group_id
  ecr_repository_url          = module.data.ecr_repository_url
  s3_bucket_name              = module.data.s3_bucket_name
  s3_bucket_arn               = module.data.s3_bucket_arn
  sqs_order_events_url        = module.data.sqs_order_events_url
  sqs_order_events_arn        = module.data.sqs_order_events_arn
  sqs_order_events_dlq_url    = module.data.sqs_order_events_dlq_url
  sqs_order_events_dlq_arn    = module.data.sqs_order_events_dlq_arn
  sqs_order_events_dlq_name   = module.data.sqs_order_events_dlq_name
  app_secrets_arn             = module.data.app_secrets_arn
  rds_master_secret_arn       = module.data.rds_master_secret_arn
  api_cpu                     = 512
  api_memory                  = 1024
  api_desired_count           = 2
  api_max_count               = 10
  worker_cpu                  = 256
  worker_memory               = 512
  worker_desired_count        = 2
  log_retention_days          = 30
  acm_certificate_arn         = var.acm_certificate_arn
}
