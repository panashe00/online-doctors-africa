# Stage 3 ledger and wallet design

## Scope

Implement the wallet and double-entry ledger without gateway integration or payouts. Support USD and ZWG in integer minor units. The product journey in `docs/system-design.md` remains authoritative.

## Posting and balances

Each operation resolves a registered `PostingRule` through dependency injection. The core validates currency, zero-sum lines and protected balances without branching on transaction type. New transaction types add a rule and tests. Store signed account movements with patient and provider balances positive and clearing balances allowed to be negative.

Top-ups debit gateway clearing and credit a patient wallet through an authorized internal path. Transfers move funds between authorized accounts. Holds reserve spendable patient funds without posting a movement. Partial capture posts the captured amount and leaves the remainder reserved. Release frees the remaining reservation. Capture credits provider pending and records the commission policy and calculated split. Finalization transfers the provider share to available and recognizes platform revenue. Cancellation posts compensating movements back to the patient and releases any remaining reservation. Commission rounds to the nearest minor unit, with the provider receiving the remainder. The default configured rate is 10%, with registered policy and rate overrides by provider type.

## Persistence and concurrency

Add forward-only migrations for ledger accounts, journal entries, lines, holds, idempotency keys, commission policies and audit events. Enforce account uniqueness and protect accounts, journals and lines from update and delete. Keep cached balances in a separate mutable projection. Enforce balanced journals per currency at commit and prevent adding lines to committed journals. Use short transactions with account locks acquired in stable order. All operations atomically persist their result and audit event; reject reuse of a key with a different request. Protected balances cannot become negative after active reservations are deducted. Reconcile cached balances against ledger sums.

## API and interface

Expose scoped wallet and earnings reads and an administrator ledger explorer and manual adjustment endpoint. Adjustments require an administrator permission, a reason and an idempotency key, and use a balanced compensating posting. Internal funding is restricted until a gateway exists. Generate the shared client from OpenAPI. Build screens using shared balance, dashboard widget, data table, status badge, confirmation and sensitive field patterns. Use Money for amounts and i18n for strings. Handle loading, empty, error and offline states. Add a shared pattern with stories and accessibility checks first if an existing component proves insufficient.

## Verification

Use red-green-refactor for domain behavior, including fast-check properties for balanced postings and protected balances. Use real Postgres integration tests for immutable records, reconciliation, idempotency, parallel double-spending and a consultation hold with a 10% split. Test partial capture, release and cancellation. Run keyboard-only Playwright flows at 360px and capture screenshots. Run lint, typecheck, the full test suite, build and design checks. Update the status and patterns documentation with results.
