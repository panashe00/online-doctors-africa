# Stage 10 go-live checklist

Every item is either evidenced as done or has an accountable owner and status. “Owner TBD” means ODA must name the individual; it is not evidence of completion.

| Area | Item | Status / evidence | Owner |
| --- | --- | --- | --- |
| Security | OWASP API Top 10 findings recorded | Done for repository static review: [findings](security/owasp-api-top-10-findings.md); deployment review remains open | API engineering; ODA security owner TBD |
| Security | Rate limiting, CORS, security headers, and request limits | Implemented; `pnpm lint` and `pnpm typecheck` pass; privacy integration covers 413, rejected Origin, and Redis rate-limit storage. Full integration still has the existing bookings discovery failure | API engineering |
| Security | Dependency audit in CI | Workflow step added; local `pnpm audit --prod --audit-level high` passes with no known vulnerabilities. Hosted run pending | ODA repository admin TBD |
| Secrets | Secret storage and rotation runbook | Open | ODA platform owner TBD |
| EHR keys | Managed key rotation and production key controls | Open; current local `EHR_FIELD_KEY` mechanism is not a production KMS rotation process | ODA platform/security owner TBD |
| Database | Automated backups and PITR configured in AWS | Open; no AWS environment is configured in this checkout | ODA platform owner TBD |
| Database | Restore drill completed and recorded | Local disposable-DB dump/restore passed; restored users 3,226, journal entries 2,305, ledger lines 5,539, payment intents 367, queue entries 256, encounters 59, orders 142. AWS PITR and staging restore remain open | ODA platform owner TBD |
| Observability | Traces, structured PHI-free logs, Sentry, and alert rules | Code and Terraform alert rules implemented; local typecheck passes. Sentry project, OTLP collector, alert destinations, and PHI review need ODA configuration | API/platform owner TBD |
| Operations | Payment, ledger discrepancy, stuck queue, and breach runbooks | Four runbooks written under `docs/runbooks/` | ODA operations owner TBD |
| Performance | k6 queue/ledger scenarios and thresholds | Scenarios and thresholds documented; not run because staging URL/credentials are not available | ODA performance owner TBD |
| Privacy | Configurable retention, consent, minor-consent, and region settings | Implemented as configuration; production values require counsel/ODA approval | Zimbabwe data-protection counsel: TBD, nominated by ODA; ODA product owner TBD |
| Privacy | Consent capture and data-subject request endpoints | Implemented; privacy integration suite passes 4 tests. Policy values and fulfillment procedures remain open | API engineering; ODA privacy owner TBD |
| Privacy | Zimbabwe legal questions resolved | Open; [question register](legal-open-questions.md) | Zimbabwe data-protection counsel: TBD, nominated by ODA |
| Infrastructure | Terraform `af-south-1` and staging environment applied | Terraform format/validation pass; apply requires ODA AWS account/role, approved region, DNS, certificate, images, and secret ARNs | ODA platform owner TBD |
| Release | Zero-downtime migration procedure exercised | Open; exercise against staging deployment | ODA release owner TBD |
| Payments | Real provider contract, credentials, webhook verification, and reconciliation | Open; fake provider only; see [vendor stub](vendor/smile-and-pay-stub.md) | ODA payments/vendor owner TBD |
| Quality | Full CI suite green, including current known E2E failures | Open; latest full test run has 82/83 API integration tests pass, with one existing bookings nurse-discovery failure. Latest Stage 9 E2E notes identify three failures in EHR, orders, and queue journeys | API/web engineering |
| Quality | 360px and keyboard checks with screenshots for any new screens | Not applicable if Stage 10 remains API/operations only; re-evaluate if screens are added | Web design-system owner TBD |

## Pilot decision

Do not interpret a locally passing suite as AWS or legal approval. ODA’s release owner should mark each open item with linked evidence or name an accepted owner and explicit pilot exception before enabling real patients or real money.

