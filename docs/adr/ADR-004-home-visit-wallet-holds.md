# ADR-004: Home visit payment holds use the wallet ledger

## Status

Accepted for Stage 9.

## Context

The home visit flow needs authorization at request time, release on decline or a no-show, and capture only after the visit is completed. The registered fake payment provider reports `supportsAuthCapture: false`. Smile & Pay has not been implemented and its support for authorization and capture is unverified in `docs/vendor/smile-and-pay-stub.md`.

## Decision

Home visit requests place an append-only ledger hold against the patient's wallet. Provider decline, cancellation before travel, and a nurse cancellation after departure release the hold. Patient cancellation after departure captures the configured fee (`HOME_VISIT_CANCEL_FEE_BPS`, default `0`) and releases the remainder. Visit completion captures the remaining held amount through the existing ledger capture flow.

In-person appointments continue to use the configured payment provider after provider acceptance. The payment grace window is 15 minutes; expiry releases the reserved slot.

## Consequences

- Home visit authorization does not depend on gateway auth/capture behavior.
- Wallet funding must be available before a home visit can be requested.
- The post-departure cancellation fee remains zero until operations configure a basis-point value.
- A live gateway auth/capture integration can be added after the vendor publishes a verified capability contract.
