terraform {
  backend "s3" {
    # Values are supplied by CD via -backend-config, including the production state key.
    bucket         = "recipe-hub-terraform-state-20260831024623971900000001"
    dynamodb_table = "recipe-hub-terraform-locks"
    region         = "ap-southeast-1"
  }
}
