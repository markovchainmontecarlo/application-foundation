# Authenticated product generator

`npm run app:create` is the way to add an application: it takes a prepared application this generator made ahead of time. Use the generator directly for a named React/Nest product foundation in this workspace. It composes native Nx generators and wires shared identity/account/UI, product-owned feature and data-access libraries, generated OpenAPI transport, a theme, scope rules, contributor routing and a non-indexing policy. It does not invent business workflows or generate public-search pages.

It generates the single supported stack: React/Vite, NestJS, PostgreSQL with Drizzle conventions and, for products with accounts, the shared Better Auth identity service. It writes only inside the product's directory; import names are `@application-foundation/<layer>/<name>`, resolved by fixed patterns in `tsconfig.base.json`. There are no stack-selection options; [scaffolding routing](AGENTS.md) lists its verification.

```sh
npx nx generate @application-foundation/scaffolding:product --help
npx nx generate @application-foundation/scaffolding:product --name=workshop --webPort=4450 --apiPort=4451 --dry-run
npx nx generate @application-foundation/scaffolding:product --name=workshop --webPort=4450 --apiPort=4451
npx nx run workshop-api:api-generate
npm run app:start -- workshop
npx nx run-many -t build,typecheck,lint -p workshop-web workshop-api
npx nx run workshop-web:seo
npx nx run workshop-api:prune
```

Names must be lowercase kebab-case; ports must be distinct, available in repository configuration, and 1024–65535. Existing destinations are refused. Native Tree/dry-run handles writes.

The product is one directory, `apps/<name>/`, with `web/`, `api/` and `libs/`. Frontend libraries are generated under `apps/<name>/libs/frontend/{feature,data-access,api-client}`; the API library `apps/<name>/libs/api` holds `src/transport`, `src/infrastructure` (pool, Drizzle database and an empty schema module) and `src/composition`, with `drizzle.config.ts` beside them. The generated product owner `apps/<name>/AGENTS.md` lists the local setup: `npm run app:start -- <name>` creates the product's role and database when missing and serves it; `npx nx run <name>-api:db-migrate` applies migrations explicitly (it reports that no migrations exist until tables are defined). Accounts need the identity service running and a grant; the local identity configuration already trusts every web origin on `127.0.0.1`. Do not give the API identity database credentials. No product grant is provisioned automatically.

The generated landing page is an anonymous Hello world with no shell; mount signed-in screens inside `AccountGate`. Agree the product's business scope before implementing business behavior. The generated profile endpoint is a foundation only. Define tables, `db-generate` migrations and browser/authorization tests for the actual product. Static marketing pages should follow [rendering guidance](../../docs/operations/new-product.md#public-pages-and-seo) instead.

Verify generator changes with `nx run scaffolding:test`, `nx run scaffolding:typecheck`, and `nx run scaffolding:smoke`. Smoke uses a disposable repository copy and the installed dependencies; it does not add a product to the working checkout or call live providers.

## Product UI previews

```bash
npx nx generate @application-foundation/scaffolding:product-ui --name=new-client --port=4480
npx nx serve new-client
npx nx run-many -t build,typecheck,lint,seo,test-ui -p new-client
npx nx lint new-client-feature
```

Use `--dry-run` to review changes. Names and ports are required. Existing destinations are refused. The generator reuses installed dependencies and does not install packages. Stop the preview server before `test-ui`, which owns the same port.

Generation gives you a buildable preview scaffold, **not three completed designs**. Follow the [product-scaffolding skill](../../.agents/skills/product-scaffolding/SKILL.md) to turn the scaffold into distinct screens. Edit product CSS tokens and feature TSX directly; no manifest or layout DSL. Generated source is owned by the product and is not synchronized with future template changes.

| Generator owns                             | AI/contributor owns                                            |
| ------------------------------------------ | -------------------------------------------------------------- |
| Nx app/library, tags, import name, Vite/Tailwind | accepted scope and acceptance criteria                         |
| routes and named screen files              | independent markup, responsive layout and interaction behavior |
| semantic token declarations                | palette, typography, density, radii, section overrides         |
| noindex preview configuration              | audience changes and appropriate public rendering              |
| contributor routing and check commands     | concrete design, copy, sourced assets, visual inspection       |
| basic route/overflow screenshots           | requirement-specific behavior tests and fidelity assessment    |

Use `product` for the authenticated React/Nest foundation. Use `product-ui` for visual exploration without a backend; connect real identity only when authorized. Generated preview login has no credential form or fake success path.

Verify the generator itself: `npx nx run scaffolding:smoke-ui` (disposable generated app, build/types/lint/SEO/browser checks).
