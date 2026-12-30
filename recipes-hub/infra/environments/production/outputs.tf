output "vpc_id" {
  description = "ID of the production VPC."
  value       = module.vpc.vpc_id
}

output "public_subnet_ids" {
  description = "Public subnets used by the production VPC."
  value       = module.vpc.public_subnet_ids
}

output "private_subnet_ids" {
  description = "Private subnets used by the production VPC."
  value       = module.vpc.private_subnet_ids
}

output "eks_cluster_name" {
  description = "Name of the production EKS cluster."
  value       = module.eks.cluster_name
}

output "application_domain" {
  description = "Public HTTPS domain for the production application."
  value       = var.application_domain
}

output "production_domain" {
  description = "Public HTTPS domain for the production application."
  value       = var.production_domain
}

output "route53_zone_id" {
  description = "Route 53 hosted zone ID used for production DNS."
  value       = var.route53_zone_id
}

output "application_certificate_arn" {
  description = "ARN of the issued shared application certificate."
  value       = data.aws_acm_certificate.application.arn
}

output "application_certificate_validation_records" {
  description = "Certificate validation is managed by the shared bootstrap environment."
  value       = []
}

output "eks_cluster_endpoint" {
  description = "Production EKS API server endpoint."
  value       = module.eks.cluster_endpoint
}

output "eks_oidc_provider_arn" {
  description = "ARN of the production EKS IRSA OIDC provider."
  value       = module.eks.oidc_provider_arn
}

output "eks_oidc_provider_url" {
  description = "Issuer URL for the production EKS IRSA OIDC provider."
  value       = module.eks.oidc_provider_url
}

output "aws_load_balancer_controller_role_arn" {
  description = "IRSA role ARN for the production AWS Load Balancer Controller."
  value       = module.eks.aws_load_balancer_controller_role_arn
}

output "rds_endpoint" {
  description = "Production PostgreSQL endpoint including port."
  value       = module.rds.db_endpoint
}

output "database_url" {
  description = "Production application database connection string."
  value       = "postgresql://${var.db_username}:${urlencode(var.db_password)}@${module.rds.db_address}:${module.rds.db_port}/${module.rds.db_name}"
  sensitive   = true
}

output "frontend_ecr_repository_url" {
  description = "Shared ECR repository URL for the frontend image."
  value       = data.aws_ecr_repository.frontend.repository_url
}

output "backend_ecr_repository_url" {
  description = "Shared ECR repository URL for the backend image."
  value       = data.aws_ecr_repository.backend.repository_url
}

output "github_actions_role_arn" {
  description = "Production GitHub Actions IAM role ARN."
  value       = module.github_actions_role.role_arn
}

output "github_actions_oidc_provider_arn" {
  description = "Shared GitHub Actions OIDC provider ARN."
  value       = data.aws_iam_openid_connect_provider.github_actions.arn
}
