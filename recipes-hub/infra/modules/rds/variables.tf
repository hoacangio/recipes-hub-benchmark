variable "project_name" {
  description = "Project name prefix for RDS resources."
  type        = string
}

variable "environment" {
  description = "Environment name used in resource tags and names."
  type        = string
}

variable "vpc_id" {
  description = "VPC ID hosting the PostgreSQL instance."
  type        = string
}

variable "private_subnet_ids" {
  description = "Private subnet IDs for the PostgreSQL subnet group."
  type        = list(string)
}

variable "eks_node_security_group_id" {
  description = "Security group ID for the EKS nodes that are allowed to reach PostgreSQL."
  type        = string
}

variable "eks_cluster_security_group_id" {
  description = "Optional EKS cluster / primary security group ID also allowed to reach PostgreSQL."
  type        = string
  default     = null
}

variable "enable_eks_cluster_security_group_rule" {
  description = "Whether to allow the EKS cluster security group to reach PostgreSQL."
  type        = bool
  default     = false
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

variable "instance_class" {
  description = "RDS instance class."
  type        = string
  default     = "db.t3.micro"
}

variable "allocated_storage" {
  description = "Allocated storage for the PostgreSQL instance in GiB."
  type        = number
  default     = 20
}

variable "tags" {
  description = "Additional tags to merge onto all RDS resources."
  type        = map(string)
  default     = {}
}
