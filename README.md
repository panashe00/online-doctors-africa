# Online Doctors Africa

Stage 0 foundation for the healthcare marketplace. The repository is a pnpm + Turborepo monorepo with a NestJS API, Next.js web app, generated OpenAPI contracts, and local Postgres, Redis, and SeaweedFS services.

## Requirements

- Node.js 24 or newer
- pnpm 11.25.0 through Corepack
- Docker Engine and Docker Compose v2

## Start from a fresh clone

```sh
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env
pnpm dev:all
```

`pnpm dev:all` starts Postgres, Redis, and SeaweedFS; waits for the services; generates Prisma Client; applies migrations and seed; generates the typed API client; and starts the API and web apps.

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) for the status page, [http://127.0.0.1:4000/docs](http://127.0.0.1:4000/docs) for Swagger, and [http://127.0.0.1:8333](http://127.0.0.1:8333) for the local S3-compatible endpoint.

## Useful commands

```sh
pnpm services:up          # Start local dependencies
pnpm db:setup             # Generate Prisma Client, migrate, and run the empty seed
pnpm contracts:generate   # Generate the OpenAPI client/types
pnpm dev                  # Start API and web after dependencies are ready
pnpm lint                 # Lint all workspaces
pnpm typecheck            # Generate contracts and typecheck all workspaces
pnpm test                 # Jest API tests, including Postgres/Redis integration; Vitest web tests
pnpm build                # Generate contracts and build API + web
pnpm test:e2e             # Playwright smoke test (requires dependencies and a build)
pnpm services:down        # Stop local dependencies; named volumes are retained
```

For an end-to-end check from a clean checkout, run:

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm services:up
pnpm db:setup
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

## Environment

Copy `.env.example` to `.env` to configure local service ports and credentials. The same defaults are used by the API for local development. Do not commit `.env` files.

## Architecture notes

- `apps/api` exposes `/health` and Swagger at `/docs`.
- `packages/contracts` is generated from the API's Swagger document; the web app uses its typed client with TanStack Query.
- `docker-compose.yml` uses `postgis/postgis`, Redis, and the official SeaweedFS image `chrislusf/seaweedfs:4.57`, pinned to its multi-platform digest. SeaweedFS creates the configured bucket at startup.
- No auth, users, or domain tables are included in Stage 0.
