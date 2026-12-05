# Application Foundation

White-label Nx monorepo for building independently owned applications on one architecture-opinionated stack. [AGENTS.md](AGENTS.md) routes contributors and [Governance](GOVERNANCE.md) owns engineering, verification and effect rules. Living [OpenSpec specifications](openspec/specs/) hold accepted requirements; the [foundation overview](docs/foundation.md) explains the common engineering foundation and routes to them.

## Purpose

Each application is generated into this workspace, reuses deliberately shared capabilities and owns its business behavior, theme, data and release artifact. Applications do not need to look or work alike, and the workspace is not a runtime product registry.

Start with the [Application Foundation entry skill](.agents/skills/application-foundation/SKILL.md), then the [capability index](docs/capabilities.md). For UI work, the [design-system skill](.agents/skills/design-system/SKILL.md) shows how to reuse controls and author tokens, themes and layouts.

## Stack

- Nx-generated thin React/Vite and NestJS applications; strict TypeScript and scoped libraries.
- shadcn Base UI controls and Tailwind semantic tokens; each application owns its theme stylesheet.
- TanStack Query, Zod, generated OpenAPI types/openapi-fetch and ordinary feature mappers; React Router for routed screens.
- A PostgreSQL/Drizzle business database per application, with reviewed migration files.
- A shared Better Auth identity service: email/password and username login, verification and recovery email via SMTP, optional Google configuration, and explicit per-application grants.
- Local PostgreSQL and Mailpit, container builds, CI checks and dependency update configuration.

## Start locally

Use Node 22.22.2+ on the Node 22 line and npm 12 (packageManager records the tested release). Docker must be running.

```sh
npm install -g npm@12.0.2
npm ci
npm run services:up
npm run identity:migrate
psql "postgresql://foundation:local-development-only@127.0.0.1:5440/postgres" -v ON_ERROR_STOP=1 \
  -c "CREATE ROLE app LOGIN PASSWORD 'local-app-only'" \
  -c "CREATE DATABASE app OWNER app"
npm run db:migrate
# Separate terminal: npm run dev:identity
npm run dev
```

| Service | Local address |
| --- | --- |
| App web | http://127.0.0.1:4400 |
| App API health / OpenAPI UI | http://127.0.0.1:4401/api/health · http://127.0.0.1:4401/api/docs |
| Identity service | http://127.0.0.1:4441 |
| Mailpit UI / SMTP | http://127.0.0.1:8040 · 127.0.0.1:1040 |
| Application PostgreSQL admin server / identity PostgreSQL | 127.0.0.1:5440 · 127.0.0.1:5442 |

The landing page is an anonymous Hello world. `GET /api/profile` answers only a signed-in, verified account granted `app`: register through an `AccountGate` screen or the identity API, open the verification email in Mailpit, then run `npm run identity:access -- grant your-email@example.test app`. Signup does not grant access. The [app owner](apps/app-web/AGENTS.md) has the complete setup. Local service credentials are disposable and must never be used in deployment. `npm run services:down` stops services and retains data volumes.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run dev:identity` | Serve `app-web` and `app-api` / the shared identity service |
| `npm run build`, `lint`, `typecheck`, `test` | Native Nx targets across all projects (lint adds the file graph and Stylelint) |
| `npm run verify` | API generation, lint, typecheck, Vitest, architecture tests and builds |
| `npm run test:e2e` | Playwright: the anonymous landing page and 401, plus identity grants, revocation, untrusted origins, sign-out and account isolation through the app API; needs local services, migrations and built APIs |
| `npm run api:generate` | Deterministic OpenAPI/client generation; never edit generated output |
| `npm run db:generate` / `npm run db:migrate` | Drizzle migration generation and application for `app-api`; review SQL before migrating |
| `npm run identity:migrate` / `npm run identity:access` | Platform identity migrations / operator grant and revoke |
| `npm run seo` | Local discovery checks of production output ([SEO usage](tools/seo/README.md)) |
| `npm run services:up` / `services:down` | Local PostgreSQL and Mailpit |
| `npm run package:api` | Pruned `app-api` deployment package with lock check |
| `npm run test:architecture` | Architecture lint plugin tests |
| `npm run openspec -- <args>` | Pinned OpenSpec CLI with the repository profile |
| `npm run format` | Prettier |

Generate applications and previews with `npx nx generate @application-foundation/scaffolding:product --help` and `npx nx generate @application-foundation/scaffolding:product-ui --help`; see [scaffolding usage](tools/scaffolding/README.md). Use native Nx generators (`npx nx g @nx/react:library`, `npx nx g @nx/nest:library`) with scope/platform/type tags for other projects and `npx shadcn@latest add <component>` for owned shared UI source.

## Layout and ownership

`apps/app-web` and `apps/app-api` compose the initial application; `libs/app/{api,frontend/api-client,frontend/data-access,frontend/feature}` own its API behavior, generated transport, UI-owned data access and screens. `apps/identity-api` and `libs/shared/{identity,account,ui}` own shared capabilities. Source libraries are bundled through Nx; they are not published packages. Give every new project exactly one `scope:`, one supported `platform:` and one `type:` tag; the [architecture lint plugin](tools/eslint-plugin-architecture/README.md) derives boundary constraints from those tags.

## Deployment

See [deployment/data lifecycle](docs/operations/deployment.md), [technology decisions](docs/operations/decisions.md), [dependency compatibility](docs/operations/dependencies.md) and the [new-product procedure](docs/operations/new-product.md).

```sh
docker build -f deploy/api.Dockerfile -t application-foundation-api:local .
docker build -f deploy/web.Dockerfile -t application-foundation-web:local .
docker build -f deploy/identity-api.Dockerfile -t application-foundation-identity:local .
```

Container definitions and CI are supplied; cloud resources are not provisioned. Production requires operator-selected accounts, region and domains, same-origin `/api` routing, secret configuration, managed databases and a controlled migration job. Production email delivery, Google login, payments, cloud rollout and disaster recovery have not been live-tested.

## Scope

Included capabilities:

- The `product` generator for authenticated React/Nest/PostgreSQL applications and the `product-ui` generator for backend-free themed previews.
- One initial application, `app`, with an anonymous landing page and a protected profile endpoint.
- Shared Better Auth identity service and per-application grants; shared account controls (`AccountGate`, `AccountForm`, `useAccountSession`).
- Shared UI controls and semantic-token mapping; application-owned theme stylesheets.
- Architecture lint plugin, local SEO checker and OpenSpec skills and configuration.

Not included:

- Example products or domain workflows.
- A selectable appearance catalogue (layouts, skins, icon collections or bundled fonts).
- A standalone starter or export outside this workspace.
- Goal or agent workflow runtimes.
- Implemented payments, file uploads or provisioned cloud infrastructure.
