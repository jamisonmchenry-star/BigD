variable "aws_region" {
  description = "AWS Region for the S3 bucket. CloudFront is global."
  type        = string
  default     = "us-east-1"
}

variable "name_prefix" {
  description = "S3 bucket prefix. A random suffix is added for uniqueness."
  type        = string
  default     = "bigd-solitaire"
}
