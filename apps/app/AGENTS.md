# App contributor routing

Read [root](../../AGENTS.md). This directory is the whole product; `web/` and `api/` only compose it. Screens live in the [feature library](libs/frontend/feature/AGENTS.md); UI-owned models and queries in `libs/frontend/data-access`; the generated client in `libs/frontend/api-client`. The [API library](libs/api/AGENTS.md) separates transport, infrastructure and composition. Run the commands below from the repository root. Product workflows and acceptance tests remain to be defined.

## Local setup

### Run

With PostgreSQL running (`npm run services:up`), serve the product:

```sh
npm run dev
```

`npm run dev` (the same as `npm run app:start -- app`) needs PostgreSQL running because it creates this product's role and database when they are missing before serving. It then serves the web app on `http://127.0.0.1:4400` and the API on port 4401 from the built API, building it only when no build exists; source edits reach the running product. The database step is `npx nx run app-api:db-provision` (`npm run db:provision`), for callers that start the built API themselves. For another local PostgreSQL server, set `POSTGRES_ADMIN_URL` to its admin URL and change `DATABASE_URL` in the [API environment example](api/.env.example).

### Schema

Migrations run only on an explicit command: `npx nx run app-api:db-migrate`. It reports that no migrations exist until the product defines tables. Define them in `libs/api/src/infrastructure/schema.ts`, run `npx nx run app-api:db-generate`, review and commit the SQL under `libs/api/migrations`, then run `db-migrate` again. Never rewrite applied migrations.

### Accounts (only when the product has them)

The landing page is an anonymous Hello world; the protected `GET /api/profile` endpoint answers only signed-in accounts granted this product. Accounts use the shared identity service: run `npm run identity:migrate` on a new identity database and `npm run dev:identity`; follow [shared identity](../../libs/shared/identity/AGENTS.md). The local identity configuration trusts every web origin on `127.0.0.1`, so this product needs no identity change. Register and verify an account through an `AccountGate` screen or the identity API, then grant it access:

```sh
npm run identity:access -- grant account@example.test app
```

A product without accounts removes `IDENTITY_URL` and `PRODUCT_ID` from its API environment example. While both settings are present and the identity service is not running, the account routes and the profile endpoint fail.

## Verification

`npm run lint`, `npm run typecheck` and `npm run build` include this product through native Nx discovery; `npx nx run-many -t lint --projects=tag:scope:app` lints just its projects. Run `npx nx run app-api:api-generate` after DTO changes, `npx nx run app-web:seo` and `npx nx run app-api:prune`. No production credentials are supplied.

Package the API with the native `prune` target and dist/apps/app-web with the existing static hosting configuration. Use [deployment guidance](../../docs/operations/deployment.md); do not imply a deployment occurred.
