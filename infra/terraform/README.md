# Stage 10 AWS staging

This root module targets `af-south-1`. It creates a two-AZ VPC, public ALB, private ECS services, private RDS PostgreSQL with automated backups/PITR, private encrypted Redis, a versioned private S3 bucket, CloudWatch logs/alarms, and Route 53 TLS ingress. ECS rolls tasks with 50% minimum healthy and 200% maximum deployment percentages.

## Bootstrap requirements

ODA must provide an AWS account and least-privilege deployment role, remote Terraform state bucket and KMS/state-lock policy, public Route 53 hosted zone, ACM certificate in `af-south-1`, immutable ECR image URIs, a Secrets Manager JSON secret, and an SNS incident topic/subscription. The `DATABASE_URL` secret must use a dedicated least-privilege application role, not the generated RDS master credential; create that role from the managed master secret after the RDS instance exists. `REDIS_URL`, `AUTH_SECRET`, a unique base64 EHR field key, Sentry DSN, and OTLP endpoint must also be supplied. Never put secret values in tfvars or state.

The Next.js client Sentry DSN is public telemetry configuration and must be passed as `NEXT_PUBLIC_SENTRY_DSN` when building the immutable web image. It is not a secret. The client error scrubber is enabled independently of that DSN.

Each API task caps its Prisma connection pool using `DATABASE_CONNECTION_LIMIT` (default 5) and `DATABASE_POOL_TIMEOUT_SECONDS` (default 10). Keep the aggregate task limit below the RDS connection budget; any scale-out policy must include that calculation.

Terraform requires an image and valid secret before ECS tasks can become healthy. Bootstrap in two controlled applies: first create the data resources and secret destination with `-var='desired_count=0'`; create the app DB role and populate the secret; then apply immutable images and desired counts. Record any temporary tfvars separately from the repository and delete them after use.

## Commands

```sh
terraform -chdir=infra/terraform init \
  -backend-config="bucket=$ODA_TF_STATE_BUCKET" \
  -backend-config="key=oda/staging/terraform.tfstate" \
  -backend-config="region=af-south-1" \
  -backend-config="encrypt=true" \
  -backend-config="use_lockfile=true"
terraform -chdir=infra/terraform validate
terraform -chdir=infra/terraform plan -out=staging.plan
terraform -chdir=infra/terraform apply staging.plan
```

The variable `db_engine_version` must be selected from the versions offered by RDS in `af-south-1` for the ODA account. Confirm image digests, backup retention, legal policy values, alert subscribers, and recovery permissions in the plan. The Terraform configuration has not been applied because the ODA account/role and required inputs are not available in this checkout.

## Operational limitations

- RDS automated backup retention defaults to 7 days and is configurable from 1 to 35 days. ODA/counsel must approve the final value.
- CloudWatch alerts fire on payment failure, a webhook event stuck in `processing` for over 60 seconds, webhook processing failures, and queue worker anomalies. ODA must configure SNS delivery and test it.
- Logs have 30-day staging retention. This is an infrastructure log setting, not the application data-retention policy.
- The staging data set must be synthetic until ODA approves the region and counsel answers cross-border hosting questions.
