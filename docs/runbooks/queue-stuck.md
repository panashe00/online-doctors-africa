# Queue stuck runbook

1. Check API, Redis, Postgres, BullMQ worker health, failed-job counts, oldest waiting age, and the last successful recovery run.
2. Use opaque consultation IDs and timestamps only. Do not include clinical details or patient/provider contact data in logs or tickets.
3. Confirm Postgres state before changing Redis. Redis queue ordering is a projection and is rebuilt from Postgres; do not manually edit consultation rows.
4. If the worker is unhealthy, restart one worker instance and observe recovery. Avoid bulk retries until idempotency and transition guards are confirmed.
5. For overdue sessions, use the supported recovery/expiry operation. Verify refunds and ledger entries by journal reference before communicating resolution.
6. Escalate repeated worker failures, growing oldest-job age, or queue-to-ledger mismatches to the incident commander.

**Owner:** ODA platform on-call (individual TBD).
