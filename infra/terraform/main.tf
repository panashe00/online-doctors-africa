data "aws_availability_zones" "available" { state = "available" }
data "aws_caller_identity" "current" {}

locals {
  azs         = slice(data.aws_availability_zones.available.names, 0, 2)
  name        = "oda-${var.environment}"
  secret_keys = ["DATABASE_URL", "REDIS_URL", "AUTH_SECRET", "EHR_FIELD_KEY", "SENTRY_DSN", "OTEL_EXPORTER_OTLP_ENDPOINT"]
  api_paths   = ["/auth/*", "/health", "/docs*", "/verification/*", "/ledger/*", "/payments/*", "/discovery/*", "/queue/*", "/socket.io/*", "/ehr/*", "/entities/*", "/orders/*", "/bookings/*", "/privacy/*"]
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true
}

resource "aws_internet_gateway" "main" { vpc_id = aws_vpc.main.id }

resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  availability_zone       = local.azs[count.index]
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index)
  map_public_ip_on_launch = true
}

resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  availability_zone = local.azs[count.index]
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, count.index + 10)
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_eip" "nat" { domain = "vpc" }
resource "aws_nat_gateway" "main" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public[0].id
  depends_on    = [aws_internet_gateway.main]
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.main.id
  }
}

resource "aws_route_table_association" "private" {
  count          = 2
  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private.id
}

resource "aws_security_group" "alb" {
  name   = "${local.name}-alb"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "app" {
  name   = "${local.name}-app"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port       = 3000
    to_port         = 3000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  ingress {
    from_port       = 4000
    to_port         = 4000
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "data" {
  name   = "${local.name}-data"
  vpc_id = aws_vpc.main.id
  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id]
  }
  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.app.id]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "main" {
  identifier                  = local.name
  engine                      = "postgres"
  engine_version              = var.db_engine_version
  instance_class              = "db.t4g.small"
  allocated_storage           = 30
  max_allocated_storage       = 100
  storage_encrypted           = true
  db_name                     = "oda"
  username                    = "oda_admin"
  manage_master_user_password = true
  db_subnet_group_name        = aws_db_subnet_group.main.name
  vpc_security_group_ids      = [aws_security_group.data.id]
  backup_retention_period     = var.backup_retention_days
  backup_window               = "18:00-19:00"
  maintenance_window          = "sun:19:00-sun:20:00"
  deletion_protection         = true
  publicly_accessible         = false
  skip_final_snapshot         = false
  final_snapshot_identifier   = "${local.name}-final"
  copy_tags_to_snapshot       = true
}

resource "aws_elasticache_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_elasticache_replication_group" "main" {
  replication_group_id       = local.name
  description                = "ODA staging Redis"
  node_type                  = "cache.t4g.micro"
  num_cache_clusters         = 1
  engine                     = "redis"
  engine_version             = "7.1"
  port                       = 6379
  subnet_group_name          = aws_elasticache_subnet_group.main.name
  security_group_ids         = [aws_security_group.data.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  automatic_failover_enabled = false
}

resource "aws_s3_bucket" "ehr" {
  bucket = "${local.name}-ehr-${data.aws_caller_identity.current.account_id}"
}
resource "aws_s3_bucket_public_access_block" "ehr" {
  bucket                  = aws_s3_bucket.ehr.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_server_side_encryption_configuration" "ehr" {
  bucket = aws_s3_bucket.ehr.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}
resource "aws_s3_bucket_versioning" "ehr" {
  bucket = aws_s3_bucket.ehr.id
  versioning_configuration { status = "Enabled" }
}
resource "aws_s3_bucket_cors_configuration" "ehr" {
  bucket = aws_s3_bucket.ehr.id
  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["GET", "HEAD", "PUT"]
    allowed_origins = [var.web_origin]
    expose_headers  = ["ETag"]
    max_age_seconds = 300
  }
}
resource "aws_s3_bucket_policy" "ehr_tls_only" {
  bucket = aws_s3_bucket.ehr.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{ Sid = "DenyInsecureTransport", Effect = "Deny", Principal = "*", Action = "s3:*", Resource = [aws_s3_bucket.ehr.arn, "${aws_s3_bucket.ehr.arn}/*"], Condition = { Bool = { "aws:SecureTransport" = "false" } } }] })
}

resource "aws_lb" "main" {
  name               = local.name
  load_balancer_type = "application"
  subnets            = aws_subnet.public[*].id
  security_groups    = [aws_security_group.alb.id]
}
resource "aws_route53_record" "staging" {
  zone_id = var.hosted_zone_id
  name    = var.staging_domain
  type    = "A"
  alias {
    name                   = aws_lb.main.dns_name
    zone_id                = aws_lb.main.zone_id
    evaluate_target_health = true
  }
}
resource "aws_lb_target_group" "web" {
  name        = "${local.name}-web"
  port        = 3000
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"
  health_check {
    path    = "/"
    matcher = "200-399"
  }
}
resource "aws_lb_target_group" "api" {
  name        = "${local.name}-api"
  port        = 4000
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"
  health_check {
    path    = "/health"
    matcher = "200"
  }
}
resource "aws_lb_listener" "https" {
  load_balancer_arn = aws_lb.main.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.certificate_arn
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.web.arn
  }
}
resource "aws_lb_listener_rule" "api" {
  listener_arn = aws_lb_listener.https.arn
  priority     = 10
  condition {
    path_pattern {
      values = local.api_paths
    }
  }
  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

resource "aws_ecs_cluster" "main" { name = local.name }
resource "aws_iam_role" "task_execution" {
  name               = "${local.name}-task-execution"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_iam_role_policy_attachment" "task_execution" {
  role       = aws_iam_role.task_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}
resource "aws_iam_role_policy" "secret_read" {
  role   = aws_iam_role.task_execution.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Action = ["secretsmanager:GetSecretValue"], Resource = var.app_secret_arn }] })
}
resource "aws_iam_role" "task" {
  name               = "${local.name}-task"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole" }] })
}
resource "aws_iam_role_policy" "ehr_access" {
  role   = aws_iam_role.task.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{ Effect = "Allow", Action = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], Resource = "${aws_s3_bucket.ehr.arn}/*" }, { Effect = "Allow", Action = ["s3:ListBucket"], Resource = aws_s3_bucket.ehr.arn }] })
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/oda/${var.environment}/api"
  retention_in_days = 30
}
resource "aws_cloudwatch_log_group" "web" {
  name              = "/oda/${var.environment}/web"
  retention_in_days = 30
}

resource "aws_cloudwatch_log_metric_filter" "payment_failure" {
  name           = "${local.name}-payment-failure"
  log_group_name = aws_cloudwatch_log_group.api.name
  pattern        = "payment_failure"
  metric_transformation {
    name      = "PaymentFailure"
    namespace = "ODA/${var.environment}"
    value     = "1"
  }
}
resource "aws_cloudwatch_log_metric_filter" "webhook_backlog" {
  name           = "${local.name}-webhook-backlog"
  log_group_name = aws_cloudwatch_log_group.api.name
  pattern        = "webhook_backlog"
  metric_transformation {
    name      = "WebhookBacklog"
    namespace = "ODA/${var.environment}"
    value     = "1"
  }
}
resource "aws_cloudwatch_log_metric_filter" "webhook_processing_failure" {
  name           = "${local.name}-webhook-processing-failure"
  log_group_name = aws_cloudwatch_log_group.api.name
  pattern        = "webhook_processing_failure"
  metric_transformation {
    name      = "WebhookProcessingFailure"
    namespace = "ODA/${var.environment}"
    value     = "1"
  }
}
resource "aws_cloudwatch_log_metric_filter" "queue_anomaly" {
  name           = "${local.name}-queue-anomaly"
  log_group_name = aws_cloudwatch_log_group.api.name
  pattern        = "queue_anomaly"
  metric_transformation {
    name      = "QueueAnomaly"
    namespace = "ODA/${var.environment}"
    value     = "1"
  }
}
resource "aws_cloudwatch_metric_alarm" "payment_failure" {
  alarm_name          = "${local.name}-payment-failure"
  namespace           = "ODA/${var.environment}"
  metric_name         = aws_cloudwatch_log_metric_filter.payment_failure.metric_transformation[0].name
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alert_topic_arn]
}
resource "aws_cloudwatch_metric_alarm" "webhook_backlog" {
  alarm_name          = "${local.name}-webhook-backlog"
  namespace           = "ODA/${var.environment}"
  metric_name         = aws_cloudwatch_log_metric_filter.webhook_backlog.metric_transformation[0].name
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alert_topic_arn]
}
resource "aws_cloudwatch_metric_alarm" "webhook_processing_failure" {
  alarm_name          = "${local.name}-webhook-processing-failure"
  namespace           = "ODA/${var.environment}"
  metric_name         = aws_cloudwatch_log_metric_filter.webhook_processing_failure.metric_transformation[0].name
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alert_topic_arn]
}
resource "aws_cloudwatch_metric_alarm" "queue_anomaly" {
  alarm_name          = "${local.name}-queue-anomaly"
  namespace           = "ODA/${var.environment}"
  metric_name         = aws_cloudwatch_log_metric_filter.queue_anomaly.metric_transformation[0].name
  statistic           = "Sum"
  period              = 60
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [var.alert_topic_arn]
}

resource "aws_ecs_task_definition" "api" {
  family                   = "${local.name}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 1024
  memory                   = 2048
  execution_role_arn       = aws_iam_role.task_execution.arn
  task_role_arn            = aws_iam_role.task.arn
  container_definitions    = jsonencode([{ name = "api", image = var.api_image, essential = true, portMappings = [{ containerPort = 4000, protocol = "tcp" }], environment = [{ name = "NODE_ENV", value = "production" }, { name = "PORT", value = "4000" }, { name = "AWS_REGION", value = var.aws_region }, { name = "HOSTING_REGION", value = var.aws_region }, { name = "S3_BUCKET", value = aws_s3_bucket.ehr.bucket }, { name = "WEB_ORIGIN", value = var.web_origin }, { name = "WEB_ALLOWED_ORIGINS", value = var.web_origin }, { name = "CONSENT_NOTICE_TEXT", value = var.consent_notice_text }, { name = "CONSENT_NOTICE_VERSION", value = var.consent_notice_version }, { name = "MINOR_CONSENT_POLICY", value = var.minor_consent_policy }, { name = "PRIVACY_RETENTION_CONFIG_JSON", value = var.retention_config_json }], secrets = [for key in local.secret_keys : { name = key, valueFrom = "${var.app_secret_arn}:${key}::" }], logConfiguration = { logDriver = "awslogs", options = { "awslogs-group" = aws_cloudwatch_log_group.api.name, "awslogs-region" = var.aws_region, "awslogs-stream-prefix" = "api" } } }])
}
resource "aws_ecs_task_definition" "web" {
  family                   = "${local.name}-web"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 512
  memory                   = 1024
  execution_role_arn       = aws_iam_role.task_execution.arn
  container_definitions    = jsonencode([{ name = "web", image = var.web_image, essential = true, portMappings = [{ containerPort = 3000, protocol = "tcp" }], environment = [{ name = "NODE_ENV", value = "production" }, { name = "NEXT_PUBLIC_API_BASE_URL", value = "https://${aws_lb.main.dns_name}" }], logConfiguration = { logDriver = "awslogs", options = { "awslogs-group" = aws_cloudwatch_log_group.web.name, "awslogs-region" = var.aws_region, "awslogs-stream-prefix" = "web" } } }])
}
resource "aws_ecs_service" "api" {
  name                               = "api"
  cluster                            = aws_ecs_cluster.main.id
  task_definition                    = aws_ecs_task_definition.api.arn
  desired_count                      = var.desired_count
  launch_type                        = "FARGATE"
  deployment_minimum_healthy_percent = 50
  deployment_maximum_percent         = 200
  network_configuration {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.app.id]
  }
  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 4000
  }
  depends_on = [aws_lb_listener.https]
}
resource "aws_ecs_service" "web" {
  name                               = "web"
  cluster                            = aws_ecs_cluster.main.id
  task_definition                    = aws_ecs_task_definition.web.arn
  desired_count                      = var.desired_count
  launch_type                        = "FARGATE"
  deployment_minimum_healthy_percent = 50
  deployment_maximum_percent         = 200
  network_configuration {
    subnets         = aws_subnet.private[*].id
    security_groups = [aws_security_group.app.id]
  }
  load_balancer {
    target_group_arn = aws_lb_target_group.web.arn
    container_name   = "web"
    container_port   = 3000
  }
  depends_on = [aws_lb_listener.https]
}
