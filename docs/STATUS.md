# Project status

Running log of completed stages, open decisions, and known gaps for Online Doctors Africa.

## Completed

- Repository guidance established in the root `AGENTS.md`.
- Initial stack and architecture decisions recorded in [ADR-001](adr/ADR-001-stack-and-architecture.md).
- Client journey source files are present as `docs/system-design.md`, `docs/system-design.txt`, and `docs/system-design.pdf`.
- Stage 0 foundation is implemented: pnpm/Turborepo workspace, NestJS API, generated OpenAPI client, Next.js status page, local services, migration and seed, tests, CI workflow, and run documentation.
- Node v24.21.0, pnpm 11.25.0, `node_modules/`, `pnpm-lock.yaml`, and explicit dependency build approvals are available. `pnpm install --frozen-lockfile` passes.
- Compose services reached healthy status using PostGIS 16, Redis 7.4, and pinned SeaweedFS 4.57. Startup created the `oda-local` bucket, verified through the SeaweedFS filer.
- The documented `pnpm dev:all` launcher was exercised successfully; `/health` returned both database and Redis as healthy, and the status page returned HTTP 200.
- The initial migration applied successfully and enables PostGIS and pgcrypto. The seed script runs successfully and is intentionally empty.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` pass. API unit tests: 2/2; API integration tests against real Postgres and Redis: 4/4; web tests: 2/2; Playwright smoke test: 1/1.
- The CI workflow YAML parses, and its install, migration, generated-contract, lint, typecheck, test, build, and Playwright steps were verified locally against the Compose services.

## Open decisions

- Third-party integration details must be added to `docs/vendor/` before implementing provider integrations, including ZB Bank Smile & Pay.

## Known gaps

- GitHub-hosted Actions has not run from this local checkout; the equivalent workflow steps pass locally. A hosted run will be available after the branch is pushed.
- The production vendor integration details, including ZB Bank Smile & Pay, remain open until documented under `docs/vendor/`.
- Next.js reports a non-fatal warning that its ESLint plugin is not detected in the shared ESLint configuration. The lint command and production build both pass.

## Stage log

| Date       | Stage                                         | Outcome                                                                                                  |
| ---------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 2026-12-14 | Repository guidance and architecture baseline | Created `AGENTS.md`, this status log, and ADR-001.                                                       |
| 2026-12-14 | Stage 0: Foundations                          | Implemented and verified locally; all CI-equivalent checks and Docker-backed integration/E2E tests pass. |

## Stage 8 decisions · 2026-12-28

- Entity-to-entity affiliations default to the `Partner` type only. Managed access is not stubbed; affiliation types and access resolution are registered extension points. See [ADR-002](adr/ADR-002-partner-affiliations.md). **Pending client confirmation.**
- A clinic/hospital pharmacy department requires separate config-driven pharmacy verification. Its status gates the prescription inbox and pharmacy selection. See [ADR-003](adr/ADR-003-pharmacy-department-verification.md). **Pending client confirmation.**

## Stage 0 details

- `pnpm dev:all` is the documented one-command local start. If local Postgres already owns port 5432, set both `POSTGRES_PORT` and `DATABASE_URL` in `.env` to use a free host port.
- The API health endpoint checks Postgres and Redis and returns a request ID; the OpenAPI-derived typed client is consumed by the Next.js status page.
- The GitHub Actions workflow runs install, lint, typecheck, unit and API integration tests, builds, and Playwright with PostGIS and Redis services.
- The browser origin and API URL defaults use `127.0.0.1` consistently, matching the Playwright and CI setup.
- The earlier npm registry and dependency build approval blockers are resolved. The frozen-lockfile install succeeds with the current `pnpm-workspace.yaml` approvals.

## Stage D2 verification

The shared UI package, localized web integration, Service rail queue layout and development dashboard demo are implemented on `codex/stage-d2-design-system`.

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm test:e2e` passed locally.
- `pnpm design:contrast` passed for light and dark tokens. The largest measured route was 190.5 KiB gzip against a 250 KiB budget.
- Storybook built successfully. `pnpm design:browser` passed 34 checks, including axe scans and the dashboard demo.
- `pnpm design:visual --update-snapshots=all` and `pnpm design:visual` both passed in the pinned `mcr.microsoft.com/playwright:v1.66.0-noble` container, with 4 visual tests. The earlier image download failure was resolved by retrying after the IPv6 network interruption.

## Palette update · 2026-12-20

The shared interface and Service rail specimens now use the five supplied greens. Contrast checks cover light and dark themes, including action text, avatar initials and control boundaries. The visual snapshots were refreshed in the pinned Playwright container.

## Stage 1 — Identity, roles and sessions · 2026-12-20

Implemented multi-role accounts, OTP signup and sign-in, rotating refresh sessions with reuse revocation, scoped context switching, permission guards and a role navigation registry. Public signup grants patient access. Demo seeds cover every role. Production OTP delivery remains unconfigured and the console sender refuses to deliver in production.

- `pnpm db:migrate` and `pnpm db:seed` passed against local Postgres.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` passed. API tests included 5 unit tests and 9 integration tests.
- `pnpm test:e2e` passed 2 tests, including patient signup, seeded nurse switching, keyboard navigation and restricted routes at 360px.
- `pnpm design:storybook` and `pnpm design:browser` passed 38 browser checks. `pnpm design:contrast`, `pnpm design:budget` and `pnpm design:visual` passed, including 4 visual tests.
- Screenshots are available for [sign-in](screenshots/identity-sign-in-360.png), [dashboard](screenshots/identity-dashboard-360.png) and [nurse navigation](screenshots/identity-nurse-360.png).

Role menu destinations outside this stage show an empty state until their features are implemented. Entity references are stored as UUIDs pending the entities module.

## Stage 2 — Provider verification and admin shell · 2026-12-20

Implemented data-driven provider requirements, credential submission, admin review and permissions, append-only verification events, in-app notifications and a console email stub. Both clinical permission flags default to disabled and are set by administrators after approval. The wizard and review screens use the shared UI package.

- `pnpm db:setup` passed against local Postgres.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` passed. API tests included 15 unit and 15 integration tests. UI tests passed 17/17 and web tests passed 2/2.
- `pnpm test:e2e` passed 3/3, including the 360px provider submission and admin approval path.
- Design checks passed 44 browser checks, 4 visual tests, contrast checks and the web budget. The largest measured route was 196.2 KiB gzip against 250 KiB.
- The SeaweedFS storage contract passed. The manually dispatched AWS staging job requires the staging environment and has not been run against AWS.

Screenshots are available for the [wizard](screenshots/verification-wizard-360.png), [admin review](screenshots/verification-review-360.png) and [approved status](screenshots/verification-approved-360.png). Setup and staging instructions are in [Provider verification](provider-verification.md).

## Stage 2 design review follow-up · 2026-12-21

Separated profile navigation from personal provider verification and scoped verification caches to the signed-in account. Logout and context changes clear those caches. The wizard validates configured fields and completed documents, blocks navigation during uploads, and preserves edits when connectivity is lost.

The admin queue now uses the shared review layout, shows submission times, and masks the applicant reference. The review screen requires opening credentials and submitted documents before offering approval confirmation. This is a screen-level review aid. The API continues to enforce administrator permissions and state transitions. Permission flags remain disabled until an administrator explicitly sets them after approval.

New submissions record their submission time, including resubmissions. Existing records without a recorded time display an unavailable label. The migration leaves those times unset.

The updated [wizard](screenshots/verification-wizard-360.png), [review](screenshots/verification-review-360.png) and [approved status](screenshots/verification-approved-360.png) screenshots show the 360px flow.

Verification passed on 2026-12-21.

- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` passed. API tests passed 15 unit and 15 integration checks, UI passed 21 tests, and web passed 10 tests.
- `pnpm test:e2e` passed 3 tests. The 360px verification path used keyboard navigation for the wizard, context switch and review. File inputs were populated through Playwright.
- `pnpm design:check` passed contrast, bundle budget, Storybook, 49 browser checks and 4 visual checks.

## Stage 3 — Ledger and wallet · 2026-12-21

Implemented multi-currency double-entry journals, immutable accounts and lines, balance projections, holds, partial capture, cancellation, finalization, commission policies and audited adjustments. Account creation and spending are serialized with database locks. Idempotency keys replay equivalent requests and reject conflicting inputs.

The wallet, provider earnings and administrator ledger explorer use the generated client and shared UI. The shared data table now presents labeled records at narrow widths. Internal funding requires administrator permission. Gateway integration and payouts remain outside this stage. Ledger accounts now use polymorphic user, entity and platform ownership. Entity administrators can view the active entity’s earnings through a registered permission. Practitioner earnings remain in the practitioner’s personal account. The entity withdrawal permission is registered for future payout work.

Verification passed against Docker Postgres and Redis.

- `pnpm lint`, `pnpm typecheck` and `pnpm build` passed.
- `pnpm test` passed 25 API unit tests, 33 API integration tests, 23 UI tests and 19 web tests.
- `pnpm test:e2e` passed 5 tests, including keyboard-only ledger flows and entity earnings at 360px.
- `pnpm design:check` passed contrast and bundle checks, Storybook, 63 browser checks and 4 visual checks.
- `pnpm db:migrate` and `pnpm db:seed` passed. The ownership migration preserves journal lines and stops if existing provider accounts require consolidation.

Screenshots are available for [wallet](screenshots/ledger-wallet-360.png), [provider earnings](screenshots/ledger-earnings-360.png), [entity earnings](screenshots/ledger-entity-earnings-360.png) and [adjustment confirmation](screenshots/ledger-adjustment-360.png).

The posting, commission and hold transition tests were observed failing before their initial implementations. Some service orchestration tests were added after the initial implementation. Later concurrency, ownership and account immutability fixes were tested before implementation.

## Stage 4 — Payments and Payment Sheet · 2026-12-22

Implemented gateway registration and capabilities, configured payment methods, deterministic fake payments, explicit intent transitions, encrypted webhook payload storage and deduplication, BullMQ polling and expiry, and atomic ledger top-ups. Provider success results must match the intent reference, amount and currency. Late success after expiry is recorded for review without crediting the wallet.

The shared Payment Sheet supports method selection, configured details, review, confirmation, pending, success and failure. The wallet uses the generated client and refreshes balances after success. The fake provider is unavailable in production.

Smile & Pay remains unimplemented because the official API reference is absent. [The integration stub](vendor/smile-and-pay-stub.md) lists the vendor questions and identifies the unverified notes. Production top-ups require the official integration details.

Verification passed locally against Docker Postgres and Redis.

```text
pnpm db:migrate / pnpm db:seed  passed
pnpm lint                     4 successful
pnpm typecheck                4 successful
pnpm test                     API 40 unit / 40 integration, UI 25, web 22
pnpm build                    2 successful
pnpm test:e2e                 6 passed
pnpm design:check             85 browser checks, 4 visual checks passed
BullMQ schedules              poll 5000 ms, expire 30000 ms
```

The payment Playwright test covers keyboard-only top-up and confirmation at 360px with an axe scan. The verification test now waits for each keyboard focus change in the provider selector after an intermittent selection failure.

Screenshots are available for [top-up](screenshots/payment-top-up-360.png), [review](screenshots/payment-review-360.png) and [success](screenshots/payment-success-360.png).

The design review follow-up adds processing feedback, step focus and field validation, consequence review, and owner-scoped recovery of uncertain submissions using the original request key. Only the opaque request key is stored in browser storage. Pending payments show the last successful status check.

Follow-up verification passed `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test` (40 API unit, 41 API integration, 28 UI and 24 web tests), `pnpm test:e2e` (6 tests), and `pnpm design:check` (87 browser and 4 visual checks).

## Stage 5 — Provider discovery · 2026-12-22

Implemented approved practitioner search, public profiles and owner-scoped profile editing. Search supports full-text relevance, specialty, language, currency-specific fee ranges and online availability. Registered SearchFilter classes supply validation, SQL conditions and UI configuration. Cursor ordering uses availability, an integer search rank and the profile ID.

The forward migrations add the specialty taxonomy, public profiles, service fees, languages, availability, a generated search vector with a GIN index, and discovery audit and idempotency records. Practitioner approval grants the doctor and allied health context in the same transaction. A migration grants that context to previously approved practitioners while preserving revoked contexts.

The seed creates 33 approved demo practitioners across eight specialties. Sign in as `doctor_allied_health@demo.oda.test` and switch to the doctor context to edit the demo profile. Availability is provider-managed in this stage. Live queue metrics and reviews remain outside this stage.

The shared search filter panel has stories for ready, loading, empty, error and offline states. Provider names in result previews use audited SensitiveField reveals. Fees use Money and availability uses StatusBadge.

Verification against Docker Postgres and Redis passed.

```text
pnpm db:migrate       18 migrations, none pending
pnpm db:seed          passed; 33 approved demo profiles
pnpm lint             4 successful
pnpm typecheck        4 successful
pnpm test             API 42 unit / 47 integration, UI 28, web 24
pnpm build            2 successful
pnpm test:e2e         8 passed
pnpm design:check     88 browser checks, 4 visual checks passed
```

The 360px Playwright paths cover keyboard-only search, profile navigation and editing. Screenshots show [search](screenshots/discovery-search-360.png), [profile](screenshots/discovery-profile-360.png) and [editor](screenshots/discovery-editor-360.png).

## Stage 5 discovery design fixes · 2026-12-22

Search filters now omit cleared values and validate fee ranges before submission. Search state survives profile navigation through the URL. Previously loaded results and profiles remain visible offline with their last-loaded time.

The editor retains drafts across profile switches and connection loss, identifies invalid fields, and disables saving offline. Shared configured fields replace the local select wrapper. Result actions have distinct accessible names and fees appear beside service names.

Verification passed locally.

```text
pnpm lint           4 successful
pnpm typecheck      4 successful
pnpm test           API 42 unit / 47 integration, UI 31, web 24
pnpm build          2 successful
pnpm test:e2e       8 passed
pnpm design:check   88 browser checks, 4 visual checks passed
```

The 360px discovery tests cover keyboard navigation, offline results, filter restoration and clearing, and offline draft retention. Screenshots show [search](screenshots/discovery-search-360.png), [profile](screenshots/discovery-profile-360.png) and [editor](screenshots/discovery-editor-360.png).

## Stage 6 — Doctor queue and consultation lifecycle · 2026-12-22

Implemented a shared queue across video, audio and chat formats. Joining captures the full fee immediately, as specified in §5 and §17b. Earnings and commission remain pending until completion. Interruption cancels the pending split and refunds the full fee to the patient wallet. Patients can rejoin with the same doctor or search for a provider at the same fee.

Postgres owns ordering and state. Redis sorted sets are rebuilt from Postgres when read, including after key loss. BullMQ schedules deadlines and periodically recovers overdue entries. The in-app doctor alert appears when an online doctor has a ready patient. Socket.IO authenticates sessions and authorizes queue subscriptions.

The queue transition table covers waiting, ready, ringing, grace, in progress, completed, interrupted and cancelled. Consultation events are append-only. Writes and ledger changes share a transaction and use idempotency keys. The fake realtime provider creates placeholder sessions only.

The initial windows are 30 seconds to answer, 15 seconds of grace, one 30-second retry, 5 minutes for a ready patient, 30 minutes waiting and a 2-hour maximum active session. Expired entries receive a full wallet refund. These defaults live in `queue-time.ts` and can be adjusted there.

The demo seed enables the doctor context for `doctor_allied_health@demo.oda.test` and an online profile. The seeded patient wallet can be used to join from provider discovery.

### Verification

```text
pnpm db:migrate      passed; 19 migrations
pnpm db:seed         passed
pnpm lint            4 successful
pnpm typecheck       4 successful
pnpm test            API 111 unit / 54 integration, UI 34, web 24
pnpm build           2 successful
pnpm test:e2e        9 passed
pnpm design:check    contrast, budget, Storybook, 91 browser and 4 visual checks passed
Queue Playwright     5 consecutive runs passed
```

Integration tests cover concurrent joins, double acceptance, Redis key loss, offline doctors, retry expiry, abandoned sessions, refunds and access control. The two-context Playwright test verifies a Socket.IO update, keyboard actions, axe checks and 360px layouts. Each run uses isolated synthetic accounts.

Screenshots show [patient queue](screenshots/queue-patient-360.png), [doctor queue](screenshots/queue-doctor-360.png) and [placeholder room](screenshots/queue-room-360.png).

## Stage 7 — EHR and prescriptions · 2026-12-23

Added encounter records, clinical notes and diagnoses, vitals, encrypted attachments, nurse assignments, and prescriptions with server-generated PDFs. The formulary search and shared clinical forms are available through the generated client.

Patients can read their own records. Approved providers can access records through their treating relationship. Doctors can document care and assign nurses to an encounter. Assigned, approved nurses can read and append vitals only. Prescribing additionally requires the provider’s current `canPrescribe` flag.

Sensitive fields and attachment contents use AES-GCM envelope encryption. The local cipher is a development stub. Production requires a unique base64-encoded 32-byte `EHR_FIELD_KEY`; managed KMS integration remains future work. The demo formulary contains illustrative data and requires clinical curation before production use. EHR access records actor, patient when known, action, reason and outcome in an append-only audit table. Clinical writes use idempotency keys and commit with their audit entries.

### Verification

```text
pnpm db:migrate      passed; 21 migrations
pnpm db:seed         passed
pnpm lint            4 successful
pnpm typecheck       4 successful
pnpm test            API 171 unit / 66 integration, UI 36, web 31
pnpm build           2 successful
pnpm test:e2e        10 passed
pnpm design:check    contrast, budget, 93 accessibility and 4 visual checks passed
```

Integration tests cover the authorization matrix, unrelated providers, missing prescribing permission, encrypted SQL and object storage, audit completeness and rollback, and concurrent retries. Playwright covers patient, doctor and nurse keyboard flows at 360px, including PDF download and offline behavior.

Screenshots show the [consult console](screenshots/ehr-console-360.png) and [patient records](screenshots/ehr-records-360.png).

The screen follow-up uses the shared ListDetail layout and dates to distinguish records. Nurse access changes now confirm the target account ID and vitals scope. Formulary search explains its minimum query, result options meet the shared touch target, and clinical forms show a saving state.

Follow-up verification passed `pnpm lint`, `pnpm typecheck`, and `pnpm build`, plus the full `pnpm test` and `pnpm test:e2e` suites. UI tests now report 39 passing tests and Playwright reports 10 passed.

## Stage 8 — Entities, affiliations and orders · 2026-12-28

Stage 8 work is implemented on `stage-8`. Hospitals, clinics, labs and pharmacies now have entity membership and portal access, Partner affiliations, services, products/inventory, and a unified order core with registered handlers for service bookings, product purchases, prescription fulfilment and lab requests. The order state machine and cross-entity authorization are tested. Pharmacy prescription quotes can be reviewed, accepted and paid through the Stage 4 payment intent flow; a successful product payment decrements inventory.

Facility pharmacy departments use a separate config-driven verification submission with facility name, licence/permit number and licence document. Department status is `none`, `pending`, `approved`, `rejected` or `revoked`; approved-only facility pharmacy selection and inbox routing are enforced. Pharmacy recommendations put Partner pharmacies first and show a recommended tag. The two design decisions remain **default pending client confirmation** in [ADR-002](adr/ADR-002-partner-affiliations.md) and [ADR-003](adr/ADR-003-pharmacy-department-verification.md).

The design gate uses ProfileCard, DataView, Money, StatusBadge, RecommendedTag, PaymentSheet and SensitiveField. The review follow-up added ResponsiveGrid to `@oda/ui`, with Storybook examples and an accessibility test, before using it for entity, catalog and order cards; `docs/design/patterns.md` documents it. Entity team and bookings routes are distinct, providers and entity admins can see incoming Partner invitations, and the portal has staff, service, product and affiliation actions. Order status definitions cover the full lifecycle, order and payment retries preserve idempotency keys, action failures are visible, and product carts aggregate quantities within one entity and currency.

Marketplace and cart screenshots were regenerated at 360px. The Playwright path checks keyboard navigation and axe accessibility. Design browser checks run serially to avoid concurrent axe runs against Storybook.

### Verification

```text
pnpm db:migrate      passed; 26 migrations, schema up to date
pnpm db:seed         passed
pnpm lint            passed
pnpm typecheck       passed
pnpm test            passed; API unit 24 suites / 185, integration 10 suites / 70, web 11 files / 42, UI 10 files / 42
pnpm test:e2e        11 passed
pnpm design:check    passed; contrast, budget, Storybook, 100 browser and 4 visual checks
Stage 8 Playwright   360px keyboard and accessibility check passed
```

Screenshots: [marketplace at 360px](screenshots/orders-marketplace-360.png) and [cart at 360px](screenshots/orders-cart-360.png).

## Stage 9 — In-person and home-visit bookings · 2026-12-29

Added in-person and home-visit booking orders with provider acceptance, unique slot claims, a 15-minute in-person payment window and expiry that releases the slot. Home visits place a wallet ledger hold at request time, release it on decline or cancellation/no-show paths, verify the arrival code before visit start, and capture the hold on completion. A configurable post-departure patient cancellation fee uses `HOME_VISIT_CANCEL_FEE_BPS` (default 0). The payment capability object reports no auth-and-capture support for the fake provider; the wallet hold fallback is recorded in [ADR-004](adr/ADR-004-home-visit-wallet-holds.md).

PostGIS stores visit and ping locations as geography points. Nearest-nurse lookup uses a GiST-backed distance filter and fresh provider pings. Patient and provider booking screens, the provider request console and the admin active visits table use existing shared UI patterns. No new UI pattern was added. Follow-up review fixes add an encrypted reason and preferred visit window, provider/service names in booking views, patient access to the latest nurse location while en route, a provider location update action, and an actionable admin data table. Entity navigation now labels the actual orders view, and the disabled primary button uses the accessible muted surface/text tokens. Patient and provider booking cards use StatusTimeline.

### Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm build`, and `pnpm test` pass. Unit totals: API 194, web 45, UI 42. API integration: 11 suites, 77 tests passed, including competing slot acceptance, hold lifecycle, masking, grace expiry, payment settlement and nearest nurse lookup.
- Stage 9 Playwright passes at 360px with keyboard input/submission, an axe scan, and the offline state. Full `pnpm test:e2e`: 9 passed, 3 failed in existing EHR, orders and queue journeys (`Answer call` absent, Cart heading absent, queue position text absent).
- `pnpm design:contrast` and `pnpm design:budget` pass. No new @oda/ui pattern was needed; Stage 9 uses SlotPicker, ProfileCard, DataView, Money, StatusBadge and ReviewQueueList.
- Prisma migration and demo seed were applied locally. Screenshot: [home visit request at 360px](screenshots/bookings-request-360.png).
- Follow-up verification: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm design:contrast`, `pnpm design:budget`, the UI suite (43 tests), the web suite (46 tests), booking API integration (8 tests), and the 360px Playwright booking journey pass. Playwright covers keyboard submission, offline state, an axe scan and saves the updated request screenshot. The latest-location display reports coordinates, timestamp and straight-line distance; it does not estimate road travel time.

## Stage 10 — Hardening and release readiness · 2026-12-29

Stage 10 is in progress on `stage-10`. The client approved implementation with counsel unresolved. Record the owner as **Zimbabwe data-protection counsel: TBD, nominated by ODA** in [ADR-005](adr/ADR-005-stage-10-privacy-and-pilot-readiness.md). Legal policy values remain configurable and the work proceeds without waiting for counsel. Open counsel questions are tracked in [docs/legal-open-questions.md](legal-open-questions.md).

- The initial static OWASP API Top 10 findings baseline is in [docs/security/owasp-api-top-10-findings.md](security/owasp-api-top-10-findings.md). It is not a penetration test or deployed AWS assessment.
- The release evidence and owner register is [docs/go-live-checklist.md](go-live-checklist.md). AWS account access, named ODA owners, counsel decisions, and vendor confirmations remain external evidence items.
- Counsel ownership is recorded exactly as **Zimbabwe data-protection counsel: TBD, nominated by ODA** in [ADR-005](adr/ADR-005-stage-10-privacy-and-pilot-readiness.md). Retention periods, consent text/version, minor-consent behavior, and hosting region are configurable. The legal question register is in [docs/legal-open-questions.md](legal-open-questions.md); counsel does not block the technical work.
- The API has Redis-backed throttling, origin allowlists, Helmet headers, a configurable request body cap, PHI-reduced logs/Sentry events, OTLP request spans, consent and data-subject request endpoints, plus safe payment/webhook/queue alert signals. Terraform defines an `af-south-1` staging footprint, and four operational runbooks are written. No new screens or @oda/ui patterns were needed; Stage 10 screens, 360px checks, keyboard checks, and screenshots are not applicable.
- Local evidence: `pnpm lint` passed; `pnpm typecheck` passed; `pnpm audit --prod --audit-level high` passed with no known vulnerabilities; Terraform validation passed; `scripts/check-postgres-restore.sh` passed against a disposable local database (users 3,226; journal entries 2,305; ledger lines 5,539; payment intents 367; queue entries 256; encounters 59; orders 142). The focused privacy suite passed 4 tests and the payment integration suite passed 9 tests, including callback retry after provider status lookup failure.
- Final local checks: `pnpm lint`, `pnpm typecheck`, `pnpm build`, Terraform validation, and `pnpm audit --prod --audit-level high` passed. The latest full `pnpm test` remains red: API integration has 11 passing suites and 82 passing tests, with one existing bookings nurse-discovery assertion failing; web and UI suites pass, and API unit tests pass. Staging k6, AWS apply/PITR restore, hosted CI, live telemetry/alerts, real payment-provider verification, legal decisions, and the known Stage 9 Playwright failures remain release evidence gaps in the go-live checklist.
- Design gate: Stage 10 uses existing operations documentation and backend endpoints, so it adds no screen pattern and no custom `apps/web` styling. `docs/design/patterns.md` records this scope.
