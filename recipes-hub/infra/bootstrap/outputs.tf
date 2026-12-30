output "state_bucket_name" {
  description = "Name of the S3 bucket that stores Terraform state."
  value       = aws_s3_bucket.state.bucket
}

output "state_bucket_arn" {
  description = "ARN of the S3 bucket that stores Terraform state."
  value       = aws_s3_bucket.state.arn
}

output "lock_table_name" {
  description = "Name of the DynamoDB table used for Terraform state locking."
  value       = aws_dynamodb_table.locks.name
}

output "lock_table_arn" {
  description = "ARN of the DynamoDB table used for Terraform state locking."
  value       = aws_dynamodb_table.locks.arn
}

output "application_certificate_arn" {
  description = "ARN of the shared application certificate used by staging and production."
  value       = aws_acm_certificate.application.arn
}

output "application_certificate_validation_records" {
  description = "DNS CNAME records that must exist at the external DNS provider before ACM issues the certificate."
  value = [for validation in aws_acm_certificate.application.domain_validation_options : {
    name  = validation.resource_record_name
    type  = validation.resource_record_type
    value = validation.resource_record_value
  }]
}
