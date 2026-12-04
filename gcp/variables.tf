variable "project_id" {
  description = "Your real GCP project ID (not the friendly display name)."
  type        = string
}

variable "location" {
  description = "Location for the Cloud Storage bucket."
  type        = string
  default     = "US"
}
