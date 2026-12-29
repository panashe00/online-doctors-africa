# Observability and alerts

The API starts an OpenTelemetry Node SDK before Nest modules load and exports request spans over OTLP when configured. Spans contain only HTTP method and response status; request path, query, body, headers, user identity, and SQL are omitted. Structured Pino request logs retain request ID and method; authorization, cookies, API keys, and set-cookie are redacted. Sentry removes request/user/context/extra/breadcrumb payloads and replaces exception messages before export.

Stage 10 emits safe event codes for payment failures, stale webhook processing, webhook processing failures, and queue worker errors. Terraform converts these codes to CloudWatch metrics and alarms. SNS delivery must be configured and tested by ODA in staging. Alert messages should contain event category, time, environment, and dashboard link only.

The EHR and application may still emit unexpected third-party instrumentation fields if an exporter or SDK is reconfigured. Keep the explicit low-cardinality span attributes and add a review before enabling auto-instrumentation or local-variable/request-body capture. Sentry’s destination region and contractual processing terms require ODA approval.
