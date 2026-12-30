variable "project_name" {
  description = "Project name prefix for EKS resources."
  type        = string
}

variable "environment" {
  description = "Environment name used in resource tags and names."
  type        = string
}

variable "cluster_name" {
  description = "Name of the EKS cluster."
  type        = string
  default     = "recipe-hub"
}

variable "kubernetes_version" {
  description = "Kubernetes version for the EKS control plane."
  type        = string
  default     = "1.36"
}

variable "vpc_id" {
  description = "VPC ID used by the EKS cluster."
  type        = string
}

variable "public_subnet_ids" {
  description = "Public subnet IDs made available to the EKS control plane and ALB discovery."
  type        = list(string)
}

variable "private_subnet_ids" {
  description = "Private subnet IDs used by the managed EKS node group."
  type        = list(string)
}

variable "tags" {
  description = "Additional tags to merge onto all EKS resources."
  type        = map(string)
  default     = {}
}

variable "cluster_admin_arns" {
  description = "IAM user/role ARNs granted AmazonEKSClusterAdminPolicy via EKS access entries, in addition to the principal that applies Terraform."
  type        = list(string)
  default     = []
}
