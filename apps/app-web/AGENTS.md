# App contributor routing

Read [root](../../AGENTS.md). This app only composes the product. Screens live in the [feature library](../../libs/app/frontend/feature/AGENTS.md); UI-owned models and queries in `libs/app/frontend/data-access`; the generated client in `libs/app/frontend/api-client`. The [API library](../../libs/app/api/AGENTS.md) separates transport, infrastructure and composition. Product workflows and acceptance tests remain to be defined.

## Local setup

1. Start local services (`npm run services:up`). In the identity service's existing configuration, append `http://127.0.0.1:4400` to `TRUSTED_ORIGINS`, preserving every existing origin (including other products). Start or restart your own identity service with that updated configuration using `npm run dev:identity`; follow [shared identity](../../libs/shared/identity/AGENTS.md). Do not replace the list with this product's origin.

2. Create this product's own business database and role on a local PostgreSQL server you choose. The example uses the compose server; for another server, change the admin URL and `DATABASE_URL` in the [API environment example](../app-api/.env.example):

   ```sh
   psql "postgresql://foundation:local-development-only@127.0.0.1:5440/postgres" -v ON_ERROR_STOP=1 \
     -c "CREATE ROLE app LOGIN PASSWORD 'local-app-only'" \
     -c "CREATE DATABASE app OWNER app"
   npx nx run app-api:db-migrate
   ```

   `db-migrate` reports that no migrations exist until the product defines tables. Define them in `libs/app/api/src/infrastructure/schema.ts`, run `npx nx run app-api:db-generate`, review and commit the SQL under `libs/app/api/migrations`, then run `db-migrate` again. Never rewrite applied migrations.

3. Serve the product with its environment. The landing page is an anonymous Hello world; the protected `GET /api/profile` endpoint answers only signed-in accounts granted this product. Register and verify an account through an `AccountGate` screen or the identity API, then grant it access:

   ```sh
   DOTENV_CONFIG_PATH=apps/app-api/.env.example npx nx run-many -t serve -p app-web app-api
   npm run identity:access -- grant account@example.test app
   ```

## Verification

`npm run lint`, `npm run typecheck` and `npm run build` include this product through native Nx discovery; `npx nx run-many -t lint --projects=tag:scope:app` lints just its projects. Run `npx nx run app-api:api-generate` after DTO changes, `npx nx run app-web:seo` and `npx nx run app-api:prune`. No production credentials are supplied.

Package the API with the native `prune` target and dist/apps/app-web with the existing static hosting configuration. Use [deployment guidance](../../docs/operations/deployment.md); do not imply a deployment occurred.
