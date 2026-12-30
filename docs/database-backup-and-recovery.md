# Database backup and recovery

## Local backup/restore check

Run `scripts/check-postgres-restore.sh` against the local Compose Postgres service. The script creates a custom-format dump, restores it into a disposable database, compares row counts for selected money/health/order tables, and drops the disposable database on exit. It must never target the configured source database for restore.

This verifies a local logical backup/restore path only. It does not prove AWS automated backup retention, point-in-time recovery, encryption, region placement, or production recoverability.

## AWS staging and production

- RDS automated backups must have an ODA-approved `backup_retention_period` (1–35 days) and deletion protection. Backups and the database must remain in counsel-approved regions.
- Restrict restore permissions to the ODA platform recovery role; log restore actions. Store application and EHR key recovery material separately from database backups.
- Before any migration with patient or ledger data, record a recovery point and verify the target restore plan.
- A staging PITR drill must restore to an isolated instance and target timestamp, run migrations in a controlled sequence, compare ledger invariants and representative row counts, then record duration, restore point, and approver.
- Production PITR must never overwrite the live instance. Promote an isolated restore only after incident commander, finance, and clinical operations approve the cutover.

## Key rotation and backup interaction

Use AWS Secrets Manager/approved KMS-managed secrets for production credentials. Rotation must support overlap: add the new credential/key, deploy and verify, re-encrypt or rewrap existing EHR data using an audited job, confirm recovery material, then revoke the old key. Current code does not yet implement managed EHR envelope-key rotation; see the go-live checklist.

**Owner:** ODA platform recovery owner (individual TBD). **RPO/RTO and retention days:** ODA decision pending counsel and business approval.
