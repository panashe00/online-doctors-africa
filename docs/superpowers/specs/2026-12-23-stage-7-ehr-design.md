# Stage 7 EHR and prescriptions

## Scope

Provide patient-owned longitudinal records, consultation-linked clinical entries and prescriptions, and an auditable access boundary. Stage 8 owns pharmacy quoting and routing. Use synthetic data for demos.

## Architecture and data

Add an EHR NestJS module with thin controllers, a policy service and an EHR repository. Link encounters to existing consultations via exported queue/verification services, keeping domain table access within each owner. Add encounters, clinical notes, vitals, attachments, access grants, EHR audit log, formulary items, prescriptions, prescription items and a pharmacy quote placeholder in forward-only migrations. Store clinical fields and prescription instructions as authenticated ciphertext. Store attachment content encrypted in the existing S3-compatible storage with opaque object keys. Use per-record data keys wrapped by a local key provider through a `FieldCipher` interface, with a replaceable managed key provider. Bind ciphertext to record identity and field using authenticated associated data. Keep keys and plaintext out of logs.

## Access and audit

Patients read their own records and prescriptions. Providers may access only records associated with their booked consultations during or after the consultation. Verify provider ownership and active context through domain services. Clinical writes are limited to the treating doctor. Prescription creation additionally requires the current verified provider profile's can_prescribe flag. Nurses assigned to an encounter may read and append its vitals only. No nurse access to notes, diagnoses or prescriptions. No access for unrelated providers, administrators or pharmacies. Use a table-driven policy with deny-by-default rules and explicit relationship facts. Grants do not override these limits.

All EHR reads and writes, including PDF downloads, pass through the audited repository boundary. Persist actor, patient, action, reason, outcome, target and timestamp without clinical content. Successful writes and their audit entries commit atomically. Audit failures prevent disclosure. Record denied requests without exposing patient existence. Enforce append-only audit records in Postgres. Require idempotency keys for health-data writes, reject conflicting reuse, and avoid storing plaintext replay bodies.

## API and UI

Define OpenAPI DTOs for records, notes, vitals, prescriptions, formulary search and PDF downloads. Generate the shared client. Generate PDFs server-side only after authorization and audit. Reuse SensitiveField, DataTable, Service rail queue, StatusBadge, StatusTimeline, Configured fields and Confirmation. Add clinical entry form and formulary selector to @oda/ui first, including stories, accessibility checks and pattern documentation. Compose patient records and the consultation console from shared components, with i18n and loading, empty, error and offline states. Disable writes offline and avoid persisting clinical data in browser storage.

## Verification

Use test-first cycles for authorization, encryption, audit and idempotency. Test every actor/action pair, cross-patient and unrelated-provider denial, nurse restrictions, revoked prescribing permission, raw SQL ciphertext, audit failure and immutability, and PDF authorization against Docker Postgres. Exercise keyboard-only 360px flows and accessibility in Playwright and capture screenshots. Run lint, typecheck, full tests, build and design checks. Review the completed change, update STATUS and commit in small conventional commits.
