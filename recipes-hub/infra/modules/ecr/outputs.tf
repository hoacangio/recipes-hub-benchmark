output "frontend_repository_name" {
  description = "Frontend ECR repository name."
  value       = try(aws_ecr_repository.this["frontend"].name, null)
}

output "frontend_repository_url" {
  description = "Frontend ECR repository URL."
  value       = try(aws_ecr_repository.this["frontend"].repository_url, null)
}

output "frontend_repository_arn" {
  description = "Frontend ECR repository ARN."
  value       = try(aws_ecr_repository.this["frontend"].arn, null)
}

output "backend_repository_name" {
  description = "Backend ECR repository name."
  value       = try(aws_ecr_repository.this["backend"].name, null)
}

output "backend_repository_url" {
  description = "Backend ECR repository URL."
  value       = try(aws_ecr_repository.this["backend"].repository_url, null)
}

output "backend_repository_arn" {
  description = "Backend ECR repository ARN."
  value       = try(aws_ecr_repository.this["backend"].arn, null)
}

output "repository_urls" {
  description = "Map of repository aliases to ECR repository URLs."
  value = {
    frontend = try(aws_ecr_repository.this["frontend"].repository_url, null)
    backend  = try(aws_ecr_repository.this["backend"].repository_url, null)
  }
}
