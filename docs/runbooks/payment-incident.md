# Payment incident runbook

1. Open an incident and record UTC start, affected environment, operator, and incident channel. Do not paste patient identifiers, card data, OTPs, tokens, or webhook bodies into chat or tickets.
2. Check API health, payment worker logs, queue depth, webhook backlog, and provider status. Use request IDs and opaque payment/order references only.
3. Pause new payment initiation through the deployment feature flag or edge routing control if outcomes are uncertain. Do not disable webhook receipt or reconciliation.
4. Preserve payment intent and webhook event records. Reconcile uncertain attempts against the provider’s authenticated status interface. Smile & Pay is not approved or implemented; do not invent a provider call.
5. Confirm amount and ISO currency against the intent and ledger. Never manually credit a wallet from a callback hint.
6. Resume initiation only after provider status, reconciliation lag, and settlement behavior are understood. Record evidence in the incident timeline and follow the breach process if sensitive data may have been exposed.

**Owner:** ODA payments incident commander (individual TBD). **Provider-specific steps:** pending official vendor documentation.
