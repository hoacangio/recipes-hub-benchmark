terraform {
  required_version = "~> 1.9"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.30"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.13"
    }
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

data "aws_caller_identity" "current" {}
data "aws_acm_certificate" "application" {
  domain      = var.certificate_domain
  statuses    = ["ISSUED"]
  most_recent = true
}
data "aws_iam_openid_connect_provider" "github_actions" {
  url = "https://token.actions.githubusercontent.com"
}
data "aws_ecr_repository" "frontend" {
  name = "${var.project_name}/frontend"
}
data "aws_ecr_repository" "backend" {
  name = "${var.project_name}/backend"
}

locals {
  common_tags = merge(var.tags, {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
    Repository  = var.github_repository
    AccountId   = data.aws_caller_identity.current.account_id
  })
}

module "vpc" {
  source = "../../modules/vpc"

  project_name = var.project_name
  environment  = var.environment
  cluster_name = var.cluster_name
  tags         = local.common_tags
}

module "eks" {
  source = "../../modules/eks"

  project_name       = var.project_name
  environment        = var.environment
  cluster_name       = var.cluster_name
  vpc_id             = module.vpc.vpc_id
  public_subnet_ids  = module.vpc.public_subnet_ids
  private_subnet_ids = module.vpc.private_subnet_ids
  tags               = local.common_tags
  cluster_admin_arns = var.cluster_admin_arns
}

module "rds" {
  source = "../../modules/rds"

  project_name               = var.project_name
  environment                = var.environment
  vpc_id                     = module.vpc.vpc_id
  private_subnet_ids         = module.vpc.private_subnet_ids
  eks_node_security_group_id = module.eks.node_security_group_id
  # Prefer the EKS-managed primary SG (always on node ENIs) plus the custom node SG.
  eks_cluster_security_group_id          = module.eks.cluster_primary_security_group_id
  enable_eks_cluster_security_group_rule = true
  db_name                                = var.db_name
  db_username                            = var.db_username
  db_password                            = var.db_password
  tags                                   = local.common_tags
}

module "github_actions_role" {
  source = "../../k8s/iam"

  project_name                     = var.project_name
  environment                      = var.environment
  cluster_name                     = module.eks.cluster_name
  cluster_arn                      = module.eks.cluster_arn
  github_repository                = var.github_repository
  state_bucket_name                = var.state_bucket_name
  lock_table_name                  = var.lock_table_name
  ecr_repository_arns              = [data.aws_ecr_repository.frontend.arn, data.aws_ecr_repository.backend.arn]
  github_actions_oidc_provider_arn = data.aws_iam_openid_connect_provider.github_actions.arn
  tags                             = local.common_tags
}
