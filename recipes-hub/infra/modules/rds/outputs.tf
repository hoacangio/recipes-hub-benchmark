output "db_instance_arn" {
  description = "ARN of the PostgreSQL instance."
  value       = aws_db_instance.this.arn
}

output "db_endpoint" {
  description = "PostgreSQL endpoint including port."
  value       = aws_db_instance.this.endpoint
}

output "db_address" {
  description = "Hostname address of the PostgreSQL instance."
  value       = aws_db_instance.this.address
}

output "db_port" {
  description = "Port used by the PostgreSQL instance."
  value       = aws_db_instance.this.port
}

output "db_name" {
  description = "Database name provisioned on the PostgreSQL instance."
  value       = aws_db_instance.this.db_name
}

output "db_username" {
  description = "Master username for the PostgreSQL instance."
  value       = aws_db_instance.this.username
  sensitive   = true
}

output "db_password" {
  description = "Master password for the PostgreSQL instance."
  value       = var.db_password
  sensitive   = true
}

output "security_group_id" {
  description = "Security group ID attached to the PostgreSQL instance."
  value       = aws_security_group.this.id
}
