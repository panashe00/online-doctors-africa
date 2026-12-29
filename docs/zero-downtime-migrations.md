# Zero-downtime migration procedure

1. Classify the change. Reject any attempt to edit a merged migration. Identify compatibility with both the currently deployed and next application versions.
2. Take and verify the approved recovery point. Confirm migration lock behavior, expected duration, and affected indexes/constraints.
3. **Expand:** add nullable columns, additive tables/indexes, or new enum values that old code tolerates. Avoid long table rewrites and blocking validation on large tables.
4. Deploy code that can read old and new representations and writes the new representation safely. Keep old behavior available while instances roll.
5. Backfill in bounded, resumable batches with progress, rate limits, and consistency checks. Do not hold a table-wide transaction across the backfill.
6. Verify counts, constraints, ledger invariants, privacy audit completeness, and queue/payment behavior. Observe the staging environment before production.
7. **Contract:** after all old instances are gone and rollback no longer needs the old shape, remove old columns/paths in a later forward-only migration.
8. If an issue appears, roll application code back only when schema compatibility allows it. Correct data using a new forward migration or compensating records; never edit migration history.

Record approver, recovery point, migration IDs, observed lock duration, deploy window, and rollback decision in the release record.
