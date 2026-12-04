output "website_url" {
  description = "Public HTTPS URL of Solitaire through CloudFront."
  value       = "https://${aws_cloudfront_distribution.site.domain_name}"
}

output "s3_bucket_name" {
  description = "Private S3 bucket containing the game files."
  value       = aws_s3_bucket.site.bucket
}
