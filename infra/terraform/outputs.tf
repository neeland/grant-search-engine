output "web_service_url" {
  value = google_cloud_run_v2_service.web.uri
}

output "artifact_registry_repo" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.containers.repository_id}"
}

output "cloud_sql_connection_name" {
  value = google_sql_database_instance.postgres.connection_name
}

output "assets_bucket" {
  value = google_storage_bucket.assets.name
}
