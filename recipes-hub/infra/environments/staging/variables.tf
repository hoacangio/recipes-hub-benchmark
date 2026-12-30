variable "aws_region" {
  description = "AWS region for the staging environment."
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Project name prefix for staging resources."
  type        = string
  default     = "recipe-hub"
}

variable "environment" {
  description = "Environment name used in resource tags and names."
  type        = string
  default     = "staging"
}

variable "cluster_name" {
  description = "Name of the EKS cluster."
  type        = string
  default     = "recipe-hub"
}

variable "application_domain" {
  description = "Public DNS name served by the ALB and validated through the external DNS provider."
  type        = string
  default     = "staging.recipe-hub.xyz"
}

variable "production_domain" {
  description = "Public DNS name served by the production ALB."
  type        = string
  default     = "recipe-hub.xyz"
}

variable "certificate_domain" {
  description = "Primary name on the ACM certificate, covering both staging and production domains."
  type        = string
  default     = "*.recipe-hub.xyz"
}

variable "route53_zone_id" {
  description = "Public Route 53 hosted zone ID for recipe-hub.xyz."
  type        = string
  default     = "Z09536343I9KVJISP0GRP"
}

variable "github_repository" {
  description = "GitHub repository allowed to assume the GitHub Actions deployment role."
  type        = string
  default     = "hoacangio/he-thong-phat-hien-vuln-tu-dong"
}

variable "state_bucket_name" {
  description = "Name of the bootstrap Terraform state bucket used by the GitHub Actions IAM policy."
  type        = string
  default     = "REPLACE_WITH_BOOTSTRAP_BUCKET_NAME"
}

variable "lock_table_name" {
  description = "Name of the bootstrap DynamoDB lock table used by the GitHub Actions IAM policy."
  type        = string
  default     = "recipe-hub-terraform-locks"
}

variable "db_name" {
  description = "Initial PostgreSQL database name."
  type        = string
  default     = "recipehub"
}

variable "db_username" {
  description = "Master username for PostgreSQL."
  type        = string
  default     = "recipehub"
}

variable "db_password" {
  description = "Master password for PostgreSQL."
  type        = string
  sensitive   = true
}

variable "tags" {
  description = "Additional tags to merge onto all staging resources."
  type        = map(string)
  default     = {}
}

variable "cluster_admin_arns" {
  description = "IAM user/role ARNs granted cluster-admin access to the staging EKS cluster via access entries, in addition to whichever principal applies Terraform."
  type        = list(string)
  default     = []
}
