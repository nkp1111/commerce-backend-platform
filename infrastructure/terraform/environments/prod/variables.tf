variable "project_name" {
  type    = string
  default = "commerce-backend"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

variable "availability_zones" {
  type    = list(string)
  default = ["us-east-1a", "us-east-1b"]
}

variable "acm_certificate_arn" {
  type    = string
  default = ""
}
