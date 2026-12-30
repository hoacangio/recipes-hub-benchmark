output "vpc_id" {
  description = "ID of the VPC."
  value       = aws_vpc.this.id
}

output "public_subnet_ids" {
  description = "IDs of the public subnets."
  value       = [for key in sort(keys(aws_subnet.public)) : aws_subnet.public[key].id]
}

output "private_subnet_ids" {
  description = "IDs of the private subnets."
  value       = [for key in sort(keys(aws_subnet.private)) : aws_subnet.private[key].id]
}

output "nat_instance_id" {
  description = "EC2 instance ID of the fck-nat instance."
  value       = aws_instance.fck_nat.id
}

output "nat_primary_network_interface_id" {
  description = "Primary network interface ID for the fck-nat instance."
  value       = aws_instance.fck_nat.primary_network_interface_id
}

output "private_route_table_id" {
  description = "Route table ID shared by the private subnets."
  value       = aws_route_table.private.id
}
