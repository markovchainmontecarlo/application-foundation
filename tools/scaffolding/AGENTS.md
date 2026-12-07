# Scaffolding generator contributor routing

Read [root](../../AGENTS.md) and [usage](README.md). Root Governance applies. Consult installed Nx generator exports and schemas before changing composition.

## Composition and ownership

Discover inputs with `npx nx generate @application-foundation/scaffolding:<generator> --help`; [generators.json](generators.json) maps each generator to its implementation and schema. Confirm current options and output against those files when usage prose differs.

| Generator | Owned work |
|---|---|
| `product` | Native React/Nest projects on the single supported stack; business workflows remain product-owned |
| `product-ui` | Preview wiring and editable screen files; follow the [product-scaffolding skill](../../.agents/skills/product-scaffolding/SKILL.md) for actual designs |

`product` generates one supported stack: React/Vite web, NestJS API, a product-owned PostgreSQL database (Drizzle conventions) and, for products with accounts, the shared Better Auth identity service. It writes only inside the product's directory, `apps/<name>/` (`web/`, `api/`, `libs/` and the product owner `AGENTS.md`), restoring shared root files the native generators touch; import names follow the fixed `@application-foundation/<layer>/<name>` patterns. `npm run app:create` ([tools/apps.ts](../apps.ts)) uses it to prepare applications ahead of time. Its only options are `name`, `webPort` and `apiPort`; Nx schema validation refuses anything else. Templates live in one `files/` tree rendered once. Generated source belongs to the product; shared library imports remain maintained dependencies. This generator integrates into the Application Foundation workspace and does not export a standalone repository. The [product stack specification](../../openspec/specs/architecture/foundation/product-stack/spec.md) owns the generated composition.

`product` and `product-ui` refuse any existing destination directory or Nx project before writing. Do not overwrite existing implementation.

## Verification

Run `npx nx run scaffolding:test` and `npx nx run scaffolding:typecheck` for generator changes, then select the affected output checks from [project targets](project.json):

| Scope | Output check and limits |
|---|---|
| Product | `npx nx run scaffolding:smoke`: disposable generated product; build, types and lint of every generated project (tag selection), SEO, native prune, the empty-migration report, generated routing links, and seeded lint/stylesheet/type errors that the root `lint`/`typecheck` scripts must reject; no database journey |
| Connected product journey | `npx nx run scaffolding:smoke-journey` with `FOUNDATION_JOURNEY_POSTGRES_URL` (admin URL of a local PostgreSQL server you select), `FOUNDATION_JOURNEY_SMTP_URL`, `FOUNDATION_JOURNEY_MAILPIT_URL`, `psql` and Playwright Chromium: runs the generated `db-provision` and migration targets, uses the documented local identity configuration (loopback origins trusted) and grants access, checks that the anonymous Hello world landing page has no shell or account form, then mounts a disposable `/account` screen with `AccountGate` and the generated profile query, checks that a root `--primary` change reaches the account form's submit `Button` and that a form-scoped `--control-height` change reaches that `Button` and the password `Input`, and drives registration, verification, grant, the database-backed profile and sign-out against a disposable identity database; removes every database, role and process it creates. [journey.ts](journey.ts) owns the steps |
| Created application lifecycle | `npx nx run scaffolding:smoke-lifecycle` with PostgreSQL on `127.0.0.1:5440` (the local admin account or `POSTGRES_ADMIN_URL`) and Playwright Chromium: makes the disposable copy a Git repository, then through the root `app:*` scripts prepares a spare (database created automatically), creates from the running spare and parses its JSON result, checks that the foundation's Git status never changes and each application's repository tracks only its files, that web and API edits reach the running application, that saving commits and pushes with the foundation revision, that another application's role cannot open its database, that creation starts a stopped spare and prepares when none is ready, that without identity settings account routes answer 404 and the profile 401 while one setting refuses to start, and that stopping works after the supervisor is killed; removes every application, role, database and process it creates. [lifecycle.ts](lifecycle.ts) owns the steps |
| UI preview | `npx nx run scaffolding:smoke-ui`: disposable generated preview, build, types, lint, SEO and browser checks; requires Playwright Chromium |

The smoke entry point is [smoke.ts](smoke.ts). Read it before changing its asserted coverage. Provider-free checks do not establish authenticated database journeys, deployed behavior or production acceptance. Report missing prerequisites rather than substituting template inspection for execution.

For routing changes, check links in edited and generated instructions. [Root CI](../../.github/workflows/verify.yml) runs `scaffolding:smoke` and `scaffolding:smoke-journey`; it does not run `scaffolding:smoke-ui` or `scaffolding:smoke-lifecycle`. No check here authorizes provider execution or deployment. Follow the [Application Foundation entry skill](../../.agents/skills/application-foundation/SKILL.md) for authoring.
