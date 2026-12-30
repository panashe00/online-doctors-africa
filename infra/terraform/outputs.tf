output "staging_url" { value = "https://${var.staging_domain}" }
output "db_endpoint" { value = aws_db_instance.main.address }
output "db_master_secret_arn" { value = aws_db_instance.main.master_user_secret[0].secret_arn }
output "redis_endpoint" { value = aws_elasticache_replication_group.main.primary_endpoint_address }
output "ehr_bucket" { value = aws_s3_bucket.ehr.bucket }
