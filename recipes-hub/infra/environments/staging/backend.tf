terraform {
  backend "s3" {
    # These values are supplied at `terraform init` time via -backend-config CLI flags
    # in the CD workflow (or locally via a .tfbackend file). Do not hardcode here.
    # Required keys: bucket, key, region, dynamodb_table, encrypt
    bucket = "recipe-hub-terraform-state-20260831024623971900000001"
    dynamodb_table = "recipe-hub-terraform-locks"
    region = "ap-southeast-1"
  }
}
