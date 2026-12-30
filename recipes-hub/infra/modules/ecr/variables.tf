variable "project_name" {
  description = "Project name prefix for the ECR repositories."
  type        = string
  default     = "recipe-hub"
}

variable "environment" {
  description = "Environment name used in repository tags."
  type        = string
}

variable "tags" {
  description = "Additional tags to merge onto all ECR repositories."
  type        = map(string)
  default     = {}
}
