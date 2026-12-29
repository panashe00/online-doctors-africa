# ADR-003: Verification for facility pharmacy departments

- **Status:** Default pending client confirmation
- **Date:** 2026-12-28

## Context

The entity journey permits hospitals and clinics to receive prescriptions through an in-house pharmacy department but asks whether the department requires pharmacy-specific licensing review.

## Decision

- A clinic or hospital pharmacy department must complete a separate pharmacy verification submission using the config-driven verification flow.
- Its requirement set contains facility name, licence/permit number, and a licence document.
- Replace the department toggle with a status of `none`, `pending`, `approved`, `rejected`, or `revoked`. Only a platform administrator's approval can set the status to `approved`.
- A facility without approved pharmacy-department verification has no prescription inbox and is omitted from pharmacy selection.

## Consequences

Facility verification and pharmacy-department verification remain separate review records. Approval and revocation are auditable state changes and gate prescription routing.
