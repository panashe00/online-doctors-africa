# ADR-002: Partner affiliations and access resolution

- **Status:** Default pending client confirmation
- **Date:** 2026-12-28

## Context

The entity journey requires invitations between entities and practitioner affiliations. It leaves open whether an entity-to-entity association can grant dashboard control to the inviting entity.

## Decision

- Stage 8 ships the `Partner` affiliation type only. It is a reciprocal display/referral relationship and grants no access to the other entity's dashboard.
- Affiliation types are registered implementations. Access resolution is behind a registered resolver interface, so a future `Managed` type can be added with a new type and resolver without changing affiliation or order core behavior.
- Do not add a `Managed` type or placeholder implementation in Stage 8.

## Consequences

Partner relationships can power recommendation ordering and public affiliation display while entity permissions remain scoped to the entity in the active session. Adding a new relationship type requires its own registered type and resolver.
