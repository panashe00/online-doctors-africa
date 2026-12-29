# Ledger discrepancy runbook

1. Restrict the investigation to authorized finance and platform operators. Record request IDs and journal references; do not copy patient details into logs or tickets.
2. Compare journal lines, account balances, payment/order references, and the balance projection for the affected currency. Confirm debits equal credits per journal.
3. Preserve affected records and database audit logs. Ledger rows are append-only; never update/delete a journal or hand-edit a balance.
4. Determine whether the cause is an unposted/duplicate event, stale projection, or provider settlement mismatch. Rebuild a projection only through the approved repository procedure.
5. Correct a proven posting error using an approved compensating journal and idempotency key. Obtain independent finance approval and record the journal reference.
6. Recheck invariants and payment reconciliation, then document cause, impact, correction, and follow-up controls.

**Owner:** ODA finance operator and independent platform approver (individuals TBD).
