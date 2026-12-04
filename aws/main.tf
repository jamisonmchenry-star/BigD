# AWS design: the browser game is HTML/CSS/JS, so it does not need
# its Node.js server when deployed as a static site.
# A PRIVATE S3 bucket stores the same front-end source files, and
# CloudFront serves them over HTTPS via Origin Access Control (OAC).
# The /api/environment endpoint is optional and not available here.

locals {
  site_assets = {
    "index.html" = "text/html; charset=utf-8"
    "style.css"  = "text/css; charset=utf-8"
    "game.js"    = "text/javascript; charset=utf-8"
  }
}

resource "random_id" "suffix" {
  byte_length = 4
}

resource "aws_s3_bucket" "site" {
  bucket        = "${var.name_prefix}-${random_id.suffix.hex}"
  force_destroy = true # Clean up uploaded game files with terraform destroy.

  tags = {
    Project   = "BigD-Solitaire"
    ManagedBy = "Terraform"
    Course    = "FinalProject"
  }
}

# Block direct public reads: only this CloudFront distribution can read S3.
resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_object" "assets" {
  for_each = local.site_assets

  bucket       = aws_s3_bucket.site.id
  key          = each.key
  source       = "${path.module}/../app/${each.key}"
  etag         = filemd5("${path.module}/../app/${each.key}")
  content_type = each.value
}

resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "solitaire-oac-${random_id.suffix.hex}"
  description                       = "Restrict direct S3 access to Solitaire site"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  comment             = "BigD Klondike Solitaire final project"
  default_root_object = "index.html"
  price_class         = "PriceClass_100"

  origin {
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_id                = "solitaire-s3"
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id

    s3_origin_config {
      origin_access_identity = ""
    }
  }

  default_cache_behavior {
    target_origin_id       = "solitaire-s3"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }

    min_ttl     = 0
    default_ttl = 3600
    max_ttl     = 86400
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

# Allow S3 GetObject only for requests signed by this distribution.
data "aws_iam_policy_document" "cloudfront_access" {
  statement {
    sid     = "AllowCloudFrontReadOnly"
    actions = ["s3:GetObject"]

    resources = ["${aws_s3_bucket.site.arn}/*"]

    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "cloudfront_access" {
  bucket     = aws_s3_bucket.site.id
  policy     = data.aws_iam_policy_document.cloudfront_access.json
  depends_on = [aws_s3_bucket_public_access_block.site]
}
