variable "aws_region" {
  description = "AWS region for the production environment."
  type        = string
  default     = "ap-southeast-1"
}

variable "project_name" {
  description = "Project name prefix for production resources."
  type        = string
  default     = "recipe-hub"
}

variable "environment" {
  description = "Environment name used in resource tags and names."
  type        = string
  default     = "production"
}

variable "cluster_name" {
  description = "Name of the production EKS cluster."
  type        = string
  default     = "recipe-hub-production"
}

variable "application_domain" {
  description = "Public DNS name served by the production ALB."
  type        = string
  default     = "recipe-hub.xyz"
}

variable "production_domain" {
  description = "Public DNS name covered by the application certificate."
  type        = string
  default     = "recipe-hub.xyz"
}

variable "certificate_domain" {
  description = "Wildcard certificate domain shared by the application environments."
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
  description = "Name of the bootstrap Terraform state bucket."
  type        = string
  default     = "REPLACE_WITH_BOOTSTRAP_BUCKET_NAME"
}

variable "lock_table_name" {
  description = "Name of the bootstrap DynamoDB lock table."
  type        = string
  default     = "recipe-hub-terraform-locks"
}

variable "db_name" {
  description = "Initial production PostgreSQL database name."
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
  description = "Additional tags to merge onto all production resources."
  type        = map(string)
  default     = {}
}

variable "cluster_admin_arns" {
  description = "IAM user/role ARNs granted cluster-admin access to the production EKS cluster via access entries, in addition to whichever principal applies Terraform."
  type        = list(string)
  default     = []
}
