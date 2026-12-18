# Online Doctors Africa

## Project

Online Doctors Africa is a healthcare marketplace connecting patients with doctors, allied health professionals, nurses, hospitals and clinics, labs, and pharmacies.

The source of truth for product behaviour is `docs/system-design.md`, a text conversion of the client's customer journey map and user flow (the original is `docs/system-design.pdf`). When this file and that document disagree, stop and ask me.

## Stack

- pnpm + Turborepo monorepo.
- `apps/api`: NestJS.
- `apps/web`: Next.js App Router.
- `packages/contracts`: OpenAPI-generated client and shared types.
- PostgreSQL + PostGIS, Prisma, Redis, BullMQ, Socket.IO.
- SeaweedFS (S3-compatible) locally; AWS S3 in production.
- Do not use MinIO: its community edition is archived and its images are no longer published.

## Architecture rules

- The API is a modular monolith: one NestJS module per domain (identity, verification, ledger, payments, discovery, queue, ehr, entities, orders). Controllers are thin, services hold logic, and repositories own DB access. Modules communicate through exported services or domain events, never through each other's tables.
- Open-Closed: where behaviour varies (payment providers, commission policy, posting rules, order types, notification channels, OTP senders, file storage, verification requirements, permissions), define an interface and register implementations under a DI token. Adding a variant must not require editing existing switch statements or the core module. Do not add abstractions outside these points.
- Money is integer minor units plus an ISO currency code. Never use floats. The system is multi-currency from day one (USD and ZiG).
- Ledger tables are append-only and enforced by the database (no UPDATE or DELETE). Corrections are new compensating entries.
- Every state machine (payment, consultation, order, verification) is explicit, with a transition table and tests for illegal transitions.
- Every write endpoint that moves money or changes health data takes an idempotency key and writes an audit event.
- Health data: never log PHI or PII; sensitive EHR fields are encrypted; every EHR read and write is audited.
- Migrations are forward-only. Never edit a merged migration.

## Contract-first workflow

For each slice: contract, migration plus seed, failing tests, implementation, web screens using the generated client, one Playwright test, update `docs/STATUS.md`.

## Testing

- TDD for domain logic (ledger, state machines, permissions). Write the failing test first.
- API integration tests run against a real Postgres from Docker, not mocks.
- Playwright covers each slice's main user path. Seed scripts must make every slice demoable with one command.
- Never mark a task done without running lint, typecheck, and the tests and showing me the output.

## Working rules

- Start each stage by proposing a plan and wait for my approval.
- Do not invent third-party API details. Read `docs/vendor/` and ask me if something is missing.
- Make small commits using conventional commit messages. One stage per branch.
- If a requirement is ambiguous, ask one focused question instead of guessing.
- The sandbox may block network access or Docker. If a command you need is blocked, tell me the exact command and why instead of working around it.
- If you make the same mistake twice, stop and propose a rule to add to this file.
- When moving or deleting files, update lint paths and verify every configured path exists before running lint.

## UI RULES

- Use only @oda/ui components and tokens. No raw colour or spacing values in apps.
- A new pattern is added to @oda/ui with stories and accessibility checks before any feature uses it.
- Role differences are expressed through config and composition. Never fork a component per role.
- Dashboards use DashboardLayout and the widget registry.
- Every data view handles loading, empty, error and offline.
- Money always renders through Money. Never format amounts inline.
- Clinical or personal data shown in lists or previews uses SensitiveField.
- All user-facing strings go through i18n.
