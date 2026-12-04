output "website_url" {
  description = "HTTPS path-style URL to the Solitaire home page."
  value       = "https://storage.googleapis.com/${google_storage_bucket.site.name}/index.html"
}

output "bucket_name" {
  description = "Public GCS bucket for this student project."
  value       = google_storage_bucket.site.name
}
