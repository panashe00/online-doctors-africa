# Secrets handling and key rotation

## Storage and access

- Local values belong in an untracked `.env`; `.env.example` contains placeholders only.
- AWS values belong in Secrets Manager/KMS with access granted only to the ECS task execution role and designated ODA platform operators. Terraform inputs must contain secret ARNs, never secret values.
- Do not place credentials, OTPs, access tokens, raw webhook payloads, patient identifiers, or clinical values in logs, traces, CI output, issue trackers, or Terraform state.
- Production boot must fail when core signing, telemetry, consent, and hosting configuration is missing. The ODA app database role should have only runtime privileges needed by the application; migration credentials should be separate and short-lived.

## Rotation sequence

1. Create the replacement secret/key and retain the old key during a defined overlap period.
2. Deploy the new credential to one staging task and verify DB, Redis, signing, S3, Sentry, and OTLP connectivity without logging values.
3. Roll the remaining tasks and verify error rates and synthetic workflows.
4. For the EHR field key, rewrap/re-encrypt all existing data using an audited resumable migration before revoking the old key. The current EHR cipher does not implement managed key versions or rewrap; production rotation is therefore an owned blocker until that work and a recovery test are completed.
5. Revoke the old credential, confirm old access fails, record actor/time/key version, and ensure backup recovery material is separately available.

Rotation incidents follow `docs/runbooks/data-breach.md` if exposure is suspected. Payment credentials remain unavailable until the official provider integration and vendor rotation instructions are supplied.
