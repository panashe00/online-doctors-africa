# ADR-001: Stack and architecture baseline

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Online Doctors Africa is a multi-currency healthcare marketplace connecting patients with healthcare providers and facilities. The platform needs clear domain boundaries, reliable money movement, auditable health-data access, and a workflow that keeps API contracts and web clients aligned.

## Decision

### Stack

- Use pnpm and Turborepo for the monorepo.
- Build `apps/api` as a NestJS API and `apps/web` with Next.js App Router.
- Keep OpenAPI-generated clients and shared types in `packages/contracts`.
- Use PostgreSQL with PostGIS, Prisma, Redis, BullMQ, Socket.IO, and SeaweedFS (S3-compatible) for local file storage.
- Use AWS S3 for production file storage.
- Do not use MinIO because its community edition is archived and its images are no longer published.
- Represent money as integer minor units with an ISO currency code. Support USD and ZiG from day one.

### Architecture

- Structure the API as a modular monolith with domain modules for identity, verification, ledger, payments, discovery, queue, EHR, entities, and orders.
- Keep controllers thin, put application/domain logic in services, and make repositories own database access.
- Allow modules to communicate through exported services or domain events, not by querying one another's tables.
- For the identified variable behaviours (payment providers, commission policy, posting rules, order types, notification channels, OTP senders, file storage, verification requirements, and permissions), define interfaces and register implementations through NestJS DI tokens. Do not add abstractions outside those variation points.
- Enforce append-only ledger tables in the database. Correct mistakes with compensating entries.
- Define explicit transition tables for payment, consultation, order, and verification state machines, and test illegal transitions.
- Require idempotency keys and audit events for write endpoints that move money or change health data.
- Never log PHI or PII. Encrypt sensitive EHR fields and audit every EHR read and write.
- Keep database migrations forward-only; never edit a merged migration.

### Delivery and verification

- Work contract-first for each slice: contract, migration and seed, failing tests, implementation, web screens using the generated client, one Playwright test, and a status update.
- Use TDD for ledger, state machine, and permission logic.
- Run API integration tests against real Postgres from Docker, not mocks. Cover each slice's main user path with Playwright and make every slice demoable with a one-command seed.
- Do not mark work done without running lint, typecheck, and tests and showing their output.
- Use small conventional commits, one stage per branch, and propose a plan for approval before each stage.
- Consult `docs/vendor/` for third-party API details; ask for missing details rather than inventing them.

### Stage 0 choices

- The local PostGIS service uses `postgis/postgis:16-3.5-alpine`; Redis uses `redis:7.4-alpine`.
- Local SeaweedFS uses the official `chrislusf/seaweedfs:4.57` image pinned to its multi-platform index digest `sha256:ac75168c58bd25cb9a01ae7e41647373c53a20894ed5696f3aa2d17f12a29e6f`. The [official SeaweedFS Docker guide](https://github.com/seaweedfs/seaweedfs/blob/master/docker/README.md) names `chrislusf/seaweedfs`; Docker Hub lists release 4.57 and the matching index digest.
- Stage 0's Prisma schema intentionally has no models. The first forward-only migration enables PostGIS and pgcrypto.
- Nest Swagger generates `packages/contracts/openapi.json`; OpenAPI TypeScript generates `packages/contracts/src/generated/paths.ts`; web requests use an `openapi-fetch` client typed from those generated paths.
- `pnpm dev:all` starts Compose services, applies migration and seed, generates contracts, then starts the API and web apps.

## Consequences

- Contracts define the boundary between backend and web clients, while generated clients reduce drift between them.
- The modular monolith keeps deployment simple while domain interfaces and event boundaries protect ownership.
- Database enforcement, idempotency, and audit records support reliable financial and health-data workflows.
- Local and production object storage use the S3 interface with different implementations.
- Stages require explicit approval, and completion claims require visible lint, typecheck, and test output.
