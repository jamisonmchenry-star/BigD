# GCP design: Cloud Storage serves the same browser-based Klondike
# Solitaire HTML/CSS/JS files. The optional Node /api/environment endpoint
# isn't needed to play. Public read access could be blocked by an
# organization's Public Access Prevention policy; see README.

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

resource "google_storage_bucket" "site" {
  project                     = var.project_id
  name                        = "${var.project_id}-solitaire-${random_id.suffix.hex}"
  location                    = var.location
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  force_destroy               = true # Only safe in a disposable student project.

  website {
    main_page_suffix = "index.html"
    not_found_page   = "index.html"
  }
}

# A simple static website needs public object READ permission.
# Some projects forbid allUsers; this was not deployed or verified.
resource "google_storage_bucket_iam_member" "public_site" {
  bucket = google_storage_bucket.site.name
  role   = "roles/storage.objectViewer"
  member = "allUsers"
}

resource "google_storage_bucket_object" "assets" {
  for_each = local.site_assets

  bucket         = google_storage_bucket.site.name
  name           = each.key
  source         = "${path.module}/../app/${each.key}"
  content_type   = each.value
  detect_md5hash = filemd5("${path.module}/../app/${each.key}")
  cache_control  = "no-cache"
}
