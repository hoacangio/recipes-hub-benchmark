output "vpc_id" {
  description = "ID of the staging VPC."
  value       = module.vpc.vpc_id
}

output "public_subnet_ids" {
  description = "Public subnets used by the staging VPC."
  value       = module.vpc.public_subnet_ids
}

output "private_subnet_ids" {
  description = "Private subnets used by the staging VPC."
  value       = module.vpc.private_subnet_ids
}

output "eks_cluster_name" {
  description = "Name of the staging EKS cluster."
  value       = module.eks.cluster_name
}

output "application_domain" {
  description = "Public HTTPS domain for the staging application."
  value       = var.application_domain
}

output "production_domain" {
  description = "Public HTTPS domain for the production application."
  value       = var.production_domain
}

output "route53_zone_id" {
  description = "Route 53 hosted zone ID used for application DNS records."
  value       = var.route53_zone_id
}

output "application_certificate_arn" {
  description = "ACM certificate ARN for the application ALB HTTPS listener."
  value       = data.aws_acm_certificate.application.arn
}

output "application_certificate_validation_records" {
  description = "Certificate validation is managed by the shared bootstrap environment."
  value       = []
}

output "eks_cluster_endpoint" {
  description = "API server endpoint for the staging EKS cluster."
  value       = module.eks.cluster_endpoint
}

output "eks_oidc_provider_arn" {
  description = "ARN of the EKS IRSA OIDC provider."
  value       = module.eks.oidc_provider_arn
}

output "eks_oidc_provider_url" {
  description = "Issuer URL for the EKS IRSA OIDC provider."
  value       = module.eks.oidc_provider_url
}

output "aws_load_balancer_controller_role_arn" {
  description = "IRSA role ARN for the AWS Load Balancer Controller service account."
  value       = module.eks.aws_load_balancer_controller_role_arn
}

output "rds_endpoint" {
  description = "PostgreSQL endpoint including port."
  value       = module.rds.db_endpoint
}

output "database_url" {
  description = "Application database connection string for the staging environment."
  # urlencode the password so reserved characters (@, #, /, :, ?, %) cannot break URI host parsing.
  value     = "postgresql://${var.db_username}:${urlencode(var.db_password)}@${module.rds.db_address}:${module.rds.db_port}/${module.rds.db_name}"
  sensitive = true
}

output "frontend_ecr_repository_url" {
  description = "ECR repository URL for the frontend image."
  value       = data.aws_ecr_repository.frontend.repository_url
}

output "backend_ecr_repository_url" {
  description = "ECR repository URL for the backend image."
  value       = data.aws_ecr_repository.backend.repository_url
}

output "github_actions_role_arn" {
  description = "IAM role ARN assumed by GitHub Actions through OIDC."
  value       = module.github_actions_role.role_arn
}

output "github_actions_oidc_provider_arn" {
  description = "IAM OIDC provider ARN for GitHub Actions."
  value       = module.github_actions_role.oidc_provider_arn
}
