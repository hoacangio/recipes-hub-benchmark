variable "aws_region" {
  description = "AWS region for the Terraform state bootstrap resources."
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Project name prefix used for bootstrap resources."
  type        = string
  default     = "recipe-hub"
}

variable "environment" {
  description = "Environment tag for bootstrap resources."
  type        = string
  default     = "bootstrap"
}

variable "tags" {
  description = "Additional tags to merge onto all bootstrap resources."
  type        = map(string)
  default     = {}
}

variable "certificate_domain" {
  description = "Wildcard certificate domain shared by the staging and production environments."
  type        = string
  default     = "*.recipe-hub.xyz"
}

variable "production_domain" {
  description = "Apex production domain added as a subject alternative name on the shared certificate."
  type        = string
  default     = "recipe-hub.xyz"
}

variable "route53_zone_id" {
  description = "Public Route 53 hosted zone ID used to validate the shared certificate."
  type        = string
  default     = "Z09536343I9KVJISP0GRP"
}

variable "state_noncurrent_version_expiration_days" {
  description = "Number of days to retain noncurrent Terraform state object versions before S3 expires them."
  type        = number
  default     = 90
}
