# ADR-005: Stage 10 privacy policy configuration and counsel ownership

- **Status:** Accepted for configurable implementation; legal values pending counsel
- **Date:** 2026-12-29
- **Counsel owner:** Zimbabwe data-protection counsel: TBD, nominated by ODA

## Context

The platform needs consent capture, data-subject request handling, retention policy, minor-consent handling, and a hosting-region setting before a patient pilot. ODA has not yet named counsel or confirmed the legal rules and text to apply. Stage 10 is authorized to proceed without that confirmation.

## Decision

- Record the counsel owner exactly as **Zimbabwe data-protection counsel: TBD, nominated by ODA**.
- Implement policy values as deployment configuration. Retention periods, consent text/version, minor-consent policy, and hosting region must not be embedded as legal conclusions in application logic.
- Keep consent records versioned and attributable to the account, purpose, and captured time. Do not treat a configurable consent string as proof that counsel approved its content.
- Accept and track data-subject requests without automatically erasing clinical or ledger records. Fulfillment, exception handling, and retention decisions require a configured policy and authorized review.
- Track unresolved counsel questions in `docs/legal-open-questions.md`. These questions are owned by ODA and do not block technical implementation.

## Consequences

- ODA must nominate counsel and provide approved values and consent language before real-patient use of the affected flows.
- Staging and production must set explicit policy configuration and deployment region values. Missing production values should fail closed where the policy affects collection or processing.
- The go-live checklist records each legal decision as an external evidence item until the approved response is attached.

