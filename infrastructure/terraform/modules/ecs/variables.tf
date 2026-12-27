variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "public_subnet_ids" {
  type = list(string)
}

variable "private_app_subnet_ids" {
  type = list(string)
}

variable "alb_security_group_id" {
  type = string
}

variable "ecs_tasks_security_group_id" {
  type = string
}

variable "ecr_repository_url" {
  type = string
}

variable "s3_bucket_name" {
  type = string
}

variable "s3_bucket_arn" {
  type = string
}

variable "sqs_order_events_url" {
  type = string
}

variable "sqs_order_events_arn" {
  type = string
}

variable "sqs_order_events_dlq_url" {
  type = string
}

variable "sqs_order_events_dlq_arn" {
  type = string
}

variable "sqs_order_events_dlq_name" {
  type = string
}

variable "image_tag" {
  description = "Initial ECR image tag for task definition bootstrap (CI deploys immutable commit SHAs)"
  type        = string
  default     = "bootstrap"
}

variable "app_secrets_arn" {
  type = string
}

variable "rds_master_secret_arn" {
  type = string
}

variable "api_cpu" {
  type    = number
  default = 256
}

variable "api_memory" {
  type    = number
  default = 512
}

variable "api_desired_count" {
  type    = number
  default = 1
}

variable "api_max_count" {
  type    = number
  default = 4
}

variable "worker_cpu" {
  type    = number
  default = 256
}

variable "worker_memory" {
  type    = number
  default = 512
}

variable "worker_desired_count" {
  type    = number
  default = 1
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "acm_certificate_arn" {
  type    = string
  default = ""
}
