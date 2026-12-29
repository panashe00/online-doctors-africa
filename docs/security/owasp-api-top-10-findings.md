# OWASP API Security Top 10 review findings

**Review date:** 2026-12-29  
**Scope:** Static review of the current API, web API proxy, CI, configuration, payment/webhook, queue, and EHR code. This is a code review baseline, not a penetration test or AWS assessment. Findings are based on repository evidence and should be revalidated after deployment.

| OWASP 2023 category | Finding and evidence | Severity | Stage 10 action / evidence |
| --- | --- | --- | --- |
| API1 Broken Object Level Authorization | Domain services contain owner and relationship checks, but a systematic cross-account authorization matrix is not documented for every route. Existing EHR and bookings tests cover selected cases. | Medium | Enumerate route ownership and add adversarial integration coverage to the release suite. Owner: API engineering. |
| API2 Broken Authentication | Session tokens are short lived and refresh tokens rotate. Before Stage 10, authentication endpoints lacked route-specific limits. | High | Redis-backed per-route/IP throttling and tighter OTP limits added in Stage 10; verify integration behavior and hosted CI. |
| API3 Broken Object Property Level Authorization | Global validation strips/blocks unknown properties. No repository-wide response-property authorization review is recorded. | Medium | Review DTOs and serialized responses, especially provider and EHR data. Owner: API engineering. |
| API4 Unrestricted Resource Consumption | Before Stage 10, no HTTP body-size cap or shared request limiter was configured; uploads were separately bounded by storage contracts. | High | Redis-backed per-route/IP limits and a configurable JSON/form body cap added; k6 thresholds are documented. Staging load run remains open. |
| API5 Broken Function Level Authorization | Permission guards exist and are tested, but no complete endpoint-to-role matrix is published. | Medium | Generate and review route authorization matrix; ensure admin and finance endpoints deny by default. |
| API6 Unrestricted Access to Sensitive Business Flows | OTP, payments, booking, and queue remain automation targets. Identity routes have tighter rate limits; other mutations share a bounded per-route/IP limit and retain idempotency. | Medium | Staging abuse/load review remains open; CloudWatch signals now cover payment failures, stale webhook processing, webhook errors, and queue worker anomalies. |
| API7 Server Side Request Forgery | Current S3 endpoints are environment configured and no arbitrary-URL route was found in this review. No dynamic egress allowlist or deployed network policy is evidenced. | Low / deployment evidence missing | Restrict production egress and disallow user-controlled storage endpoints. Owner: platform. |
| API8 Security Misconfiguration | HTTP and Socket.IO origins are now explicit configured allowlists; Helmet and a request body cap are configured; production Swagger is disabled. | Medium | Production behavior still needs hosted CI and AWS staging verification. |
| API9 Improper Inventory Management | OpenAPI is generated and tracked. No API version/deprecation or production inventory process is documented. | Medium | Document deployed API inventory, version ownership, and removal process. |
| API10 Unsafe Consumption of APIs | The real payment provider is not registered; Smile & Pay details are explicitly unverified in `docs/vendor/smile-and-pay-stub.md`. | High / pilot blocker | Keep fake payments unavailable in production; obtain official vendor docs and complete provider validation before real-money pilot. |

## Other release-critical findings

- Production EHR requires `EHR_FIELD_KEY`, currently a single configured key with no documented managed-key rotation ceremony. KMS/HSM-backed envelope key management is not implemented.
- CI now runs `pnpm audit --prod --audit-level high`; no successful hosted GitHub Actions run for this branch is evidenced yet.
- AWS staging, Terraform state, backup/PITR, restore exercise, and deployed alert destinations are not present in this checkout.
- Logs now serialize only request ID/method, response status, and generic error type; they omit URL, headers, request body, error message, and stack. Operational events use fixed names/counts. Centralized production log review is still needed.
- Counsel has not confirmed retention, consent, minors, data-subject request, cross-border, or telemedicine rules. These are tracked in `docs/legal-open-questions.md`.

Stage 10 adds a production dependency-audit CI step, Sentry event scrubbing in API and web, OTLP request spans without URL/body/identity attributes, safe operational signal events, and staging CloudWatch alarms. Hosted CI and live signal delivery are not yet evidenced.

## Evidence boundary

Local tests and static code review cannot prove AWS IAM boundaries, region placement, live key rotation, backup recoverability, Sentry data residency, external alert delivery, or real payment behavior. Those require staging evidence and named owners in the go-live checklist.

