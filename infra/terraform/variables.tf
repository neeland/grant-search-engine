variable "project_id" {
  type        = string
  description = "GCP Project ID"
}

variable "region" {
  type        = string
  default     = "asia-south1"
  description = "Primary GCP region (e.g. asia-south1 for India, europe-west1, us-central1)"
}

variable "app_name" {
  type    = string
  default = "grantatlas"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "web_image" {
  type        = string
  description = "Full Artifact Registry image URI for apps/web"
}

variable "worker_image" {
  type        = string
  description = "Full Artifact Registry image URI for services/worker"
}

variable "app_url" {
  type        = string
  description = "Public HTTPS URL of the deployed web service"
}

variable "db_tier" {
  type        = string
  default     = "db-f1-micro"
  description = "Stage 1: db-f1-micro | Stage 2: db-custom-2-8192 | Stage 3: Enterprise Plus HA"
}

variable "db_availability_type" {
  type        = string
  default     = "ZONAL"
  description = "ZONAL for Stage 1, REGIONAL (HA) for Stage 2/3"
}

variable "web_min_instances" {
  type    = number
  default = 0
}

variable "web_max_instances" {
  type    = number
  default = 5
}

variable "admin_emails" {
  type    = string
  default = ""
}
