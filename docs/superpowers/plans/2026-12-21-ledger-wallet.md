# Stage 3 ledger and wallet implementation plan

> **For agentic workers:** Use the executing-plans skill to implement these tasks in order. Track steps with checkboxes.

**Goal:** Deliver an auditable, multi-currency ledger, wallet and earnings views with holds and commission splits.

**Architecture:** A NestJS ledger module owns its repositories and uses registered posting rules and commission policies. Postgres enforces immutable, balanced journals and transactional balance protection. Generated contracts connect the API to shared UI components.

**Spec:** docs/superpowers/specs/2026-12-21-ledger-wallet-design.md

**Tech Stack:** NestJS, Prisma 6, PostgreSQL, Jest, fast-check, Next.js, Playwright, @oda/ui.

## Global constraints

- Integer minor units, USD and ZWG, with no floating-point money calculations.
- No gateway integration or payouts. Internal funding requires authorization.
- Never edit merged migrations. Never log personal or health information.
- Every money write requires an idempotency key and an atomic audit event.
- Follow AGENTS.md contract-first workflow and red-green-refactor for domain logic.
- Use only @oda/ui in web screens, i18n for text, Money for amounts, and shared status definitions.
- Keep modules from accessing each other's tables. Use exported services for provider identity and type.

## Review focus

- Simultaneous debits cannot spend the same funds.
- Reusing a key with different inputs fails without changing balances.
- Partial captures and cancellations cannot overdraw or recognize unearned revenue.
- Currency and rounding cannot lose minor units.
- Unauthorized users cannot inspect or adjust another wallet.

## Tasks

For each domain task, write the named test first, run it and observe the expected failure, implement the smallest change, rerun it, then refactor with tests green. Commit each completed task with a conventional message.

### 1. Contract and database foundation

- [x] Define ledger DTOs and endpoint signatures in apps/api/src/ledger/ledger.dto.ts and ledger.controller.ts. Reads cover own wallet, own earnings and admin journals. Writes cover authorized internal funding and reasoned admin adjustments. Internal domain services expose the six operations to future modules.
- [x] Add Prisma models in apps/api/prisma/schema.prisma and a new migration under apps/api/prisma/migrations. Use bigint amounts, explicit currency, account ownership and uniqueness, foreign keys and indexes for account history and holds. Include journals, lines, holds, idempotency and audit records, and commission policy configuration.
- [x] Enforce immutable journals and lines and per-currency balancing at commit using database triggers. Prevent insertion into already committed journals. Test these constraints against real Postgres in apps/api/test/ledger-db.e2e-spec.ts.
- [x] Seed demo wallets, balances through balanced postings, provider earnings and default 10% policies in apps/api/prisma/ledger-seed.ts, wired into seed.ts. Run pnpm db:setup and the database tests. Commit.

### 2. Posting rules and commission

- [x] Write tests in apps/api/src/ledger/posting-rules.spec.ts for zero-sum validation, currency mismatch, positive amounts and integer overflow. Observe red before implementing.
- [x] Implement PostingRule and its DI registry in posting-rule.ts and posting-registry.ts. Rules return signed account movements; core validates them without a transaction-type switch.
- [x] Write commission tests in commission-policy.spec.ts for 10000 minor units yielding 1000 commission, boundary rounding and provider override. Implement CommissionPolicy and flat percentage policy in commission-policy.ts using integer basis points and persisted configuration.
- [x] Add fast-check properties for balanced postings and conservation. Run pnpm --filter @oda/api test:unit. Commit.

### 3. Wallet operations and concurrency

- [x] Write domain tests for topUp and transfer, insufficient available funds, currency mismatch and duplicate keys. Implement LedgerService and LedgerRepository in ledger.service.ts and ledger.repository.ts.
- [x] Write tests for placeHold, partial captureHold, releaseHold, overcapture and duplicate capture. Implement explicit hold transitions and remaining reservation tracking in hold.ts.
- [x] Write tests for finalizeProviderEarnings and cancellation. Implement pending gross capture with a stored split, finalization into provider available and platform revenue, and compensating cancellation.
- [x] Lock accounts in stable order inside short Prisma transactions. Serialize idempotency keys and store fingerprints, results and audit events atomically. Retry transient transaction conflicts within bounded limits.
- [x] In apps/api/test/ledger.e2e-spec.ts, exercise parallel double-spend, concurrent replay and a 10000-unit consultation capture and finalization with 9000 provider and 1000 platform. Test cancellation and rollback.
- [x] Add reconciliation against ledger sums and test discrepancy detection. Run unit and integration suites. Commit.

### 4. API and permissions

- [x] Write API integration tests for ownership, role permissions, required keys and adjustment reasons, conflicting replays and scoped provider earnings.
- [x] Implement ledger.controller.ts, ledger.module.ts and permission rules. Use identity guards and origin protection on writes. Resolve provider type through an exported service. Do not expose internal postings to arbitrary users.
- [x] Generate contracts with pnpm contracts:generate. Verify request validation, response schemas and generated client types. Run API tests and commit.

### 5. Shared patterns and screens

- [x] Confirm Balance card, Dashboard widget, Data table, Status badge, Confirmation and Sensitive field in docs/design/patterns.md. If a new pattern is needed, add its @oda/ui component, stories and accessibility checks before feature use.
- [x] Add wallet, earnings and ledger routes under apps/web/app/(authenticated)/workspace, shared data hooks and screens in apps/web/components/ledger.tsx, navigation configuration and messages/en.json translations.
- [x] Compose dashboard widgets through DashboardLayout and the registry. Render currency separately using Money. Show loading, empty, error and offline states. Require a reason and confirmation for adjustments; retain the same key on retry.
- [x] Add Playwright tests in tests/e2e/ledger.spec.ts for patient history, provider earnings and admin adjustment. Exercise keyboard-only navigation at 360px and save screenshots in docs/screenshots.
- [x] Run pnpm design:check and pnpm test:e2e. Update patterns documentation. Commit.

### 6. Verification and handoff

- [x] Run pnpm lint, pnpm typecheck, pnpm test, pnpm build, pnpm test:e2e and pnpm design:check against the required local services. Record command output and any failures.
- [x] Update docs/STATUS.md with results, limitations and screenshot links. Review the diff for authorization, immutability, currency handling and sensitive logs.
- [x] Commit the status and verification artifacts using a conventional message. Report results and any unresolved failures.

## Execution note

Verification passed as recorded in `docs/STATUS.md`. Some service orchestration tests were added after the initial implementation. Subsequent concurrency, ownership and immutability fixes followed red-green testing.
