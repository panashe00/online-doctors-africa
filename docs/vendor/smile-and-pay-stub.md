# Smile & Pay integration stub

No official Smile & Pay API reference has been supplied in this repository. No live provider is registered or implemented. The fake provider is available only outside production.

The system design describes Express Checkout with single-step and confirmation flows. The following third-party notes remain unverified until the official reference is supplied.

- Callbacks may be unsigned. Treat them as hints and check payment status server-side before posting any ledger credit.
- Credentials must stay on the server. Browser and mobile clients must never call Smile & Pay directly.
- ODA metadata must be stored locally and joined by the order reference if custom fields are unsupported.
- Numeric currency codes 840 and 924 are mapped to USD and ZWG in one place. Unknown codes are rejected.

## Questions for the vendor

1. Where is the official reference for initiation, confirmation, status checks and cancellation, including exact request and response schemas?
2. What authentication, credential rotation and sandbox setup are required?
3. What are the definitive status values, finality rules, amount units, currency codes and order-reference guarantees?
4. Are callbacks signed or otherwise authenticated? What are the callback payload, event identifiers, retries and delivery guarantees?
5. How do card tokenization, 3DS challenges, mobile-money confirmation and timeouts work? Which methods support authorization and capture?
6. Are initiation and confirmation idempotent by order reference? How should an ambiguous timeout or late successful payment be reconciled?
7. Is there support for custom fields or payouts?

Implement the provider only after these answers are documented. Do not collect card credentials in the ODA application without a documented, approved integration.
