variable "aws_region" {
  type    = string
  default = "af-south-1"
  validation {
    condition     = var.aws_region == "af-south-1"
    error_message = "Stage 10 resources must be deployed in AWS af-south-1."
  }
}

variable "environment" {
  type    = string
  default = "staging"
}
variable "vpc_cidr" {
  type    = string
  default = "10.42.0.0/16"
}
variable "db_engine_version" {
  type        = string
  description = "Approved RDS PostgreSQL engine version available in af-south-1."
}
variable "api_image" {
  type        = string
  description = "Immutable API image URI including digest."
}
variable "web_image" {
  type        = string
  description = "Immutable Next.js image URI including digest."
}
variable "app_secret_arn" {
  type        = string
  description = "Secrets Manager JSON secret with DATABASE_URL, REDIS_URL, AUTH_SECRET, EHR_FIELD_KEY, SENTRY_DSN and OTEL_EXPORTER_OTLP_ENDPOINT."
}
variable "web_origin" {
  type        = string
  description = "HTTPS browser origin for the staging web app."
}
variable "consent_notice_text" {
  type    = string
  default = ""
}
variable "consent_notice_version" {
  type    = string
  default = "unapproved-staging"
}
variable "minor_consent_policy" {
  type    = string
  default = "counsel-configured"
  validation {
    condition     = contains(["disabled", "guardian-required", "counsel-configured"], var.minor_consent_policy)
    error_message = "Use a supported configurable minor consent policy."
  }
}
variable "retention_config_json" {
  type    = string
  default = "{}"
}
variable "backup_retention_days" {
  type    = number
  default = 7
  validation {
    condition     = var.backup_retention_days >= 1 && var.backup_retention_days <= 35
    error_message = "RDS automated backup retention must be between 1 and 35 days."
  }
}
variable "desired_count" {
  type    = number
  default = 2
}
variable "certificate_arn" {
  type        = string
  description = "ACM certificate ARN in af-south-1 for the staging domain."
}
variable "staging_domain" {
  type        = string
  description = "DNS name covered by the ACM certificate, such as stage.example.org."
}
variable "hosted_zone_id" {
  type        = string
  description = "Route 53 public hosted zone containing staging_domain."
}
variable "alert_topic_arn" {
  type        = string
  description = "SNS topic ARN for the approved ODA incident notification destination."
}
