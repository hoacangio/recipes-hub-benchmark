variable "project_name" {
  description = "Project name prefix for VPC resources."
  type        = string
}

variable "environment" {
  description = "Environment name used in resource tags and names."
  type        = string
}

variable "cluster_name" {
  description = "EKS cluster name used in Kubernetes subnet discovery tags."
  type        = string
  default     = "recipe-hub"
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC."
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidrs" {
  description = "Public subnet CIDR blocks across the selected Availability Zones."
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "Private subnet CIDR blocks across the selected Availability Zones."
  type        = list(string)
  default     = ["10.0.101.0/24", "10.0.102.0/24"]
}

variable "nat_instance_type" {
  description = "Instance type for the fck-nat instance."
  type        = string
  default     = "t4g.nano"
}

variable "tags" {
  description = "Additional tags to merge onto all VPC resources."
  type        = map(string)
  default     = {}
}
