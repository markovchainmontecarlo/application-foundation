# Add a product flavor

1. Confirm the goal and capture proposed product requirements in the active OpenSpec change; synchronize accepted requirements into living specifications through the repository completion process. Use the product's `apps/<name>/AGENTS.md` for ownership, commands and links to those specifications; `web/` and `api/` point to it. Keep discovery hypotheses separate.
2. Create the product with `npm run app:create -- "Title"`, which returns a running application prepared ahead of time with the [scaffolding Nx generator](../../tools/scaffolding/README.md); use the generator directly for a named product and `npm run app:start -- <name>` to run it. It produces the single supported stack (React/Vite, NestJS, PostgreSQL/Drizzle, shared Better Auth when the product has accounts); its [routing](../../tools/scaffolding/AGENTS.md) lists verification. Keep apps limited to composition. Product-specific libraries own workflows, mappers and layouts; shared libraries remain client-neutral.
3. Give each project one `scope:`, `platform:` and `type:` tag; the generator supplies these and native Nx constraints derive from them. Do not maintain another scope list. Keep the whole product in `apps/<product>/`: frontend libraries under `apps/<product>/libs/frontend/` and backend responsibilities under `apps/<product>/libs/api/src/{transport,application,infrastructure,composition}` with domain code where useful. Add local AGENTS.md routing.
4. Copy proven theme and deployment configuration where identical; do not fork shared source unless the behavior must diverge. Wrappers/className/data-slot styles are the default customization route.
5. Define backend DTOs and regenerate that backend's OpenAPI/client types. Expose explicit UI-owned hook results and map generated transport fields in data-access; a transport-property rename should require no presentation edits. Keep mappers only where they own that boundary. Avoid exporting ORM schemas into the frontend.
6. Give the flavor/environment its own database, credentials, domains and release configuration. Apply reviewed migrations explicitly. Verify the client journey and affected shared consumers before release.

The scaffolding generator captures the common authenticated foundation; it does not generate a business domain. Its products consume shared identity/access when they have accounts while owning separate business databases, which the tools create locally when missing. Keep generated transport outputs separate from source that clients subsequently own.

A generated product starts with an anonymous Hello world landing page and no shell; its protected profile endpoint already requires a verified account with a product grant, and refuses every caller when identity is not configured. Mount signed-in screens inside `AccountGate` from the [shared account](../../libs/shared/account/AGENTS.md) library, compose public consumer pages outside it, and keep protected features behind the existing shared identity and product-access checks. Choose these route boundaries from the product requirements; do not weaken backend authorization to expose public pages.

## Theme and layout authoring

A generated product's theme is `apps/<name>/web/src/styles.css`: neutral `--<name>-*` primitives, semantic roles, component tokens and a `prefers-color-scheme: dark` block on top of the shared UI mapping. Replace those values with the product's identity. Author an application shell, when the product needs one, as a router layout route in the product feature library.

Follow the [semantic tokens](../../openspec/specs/visual/theming/semantic-tokens/spec.md) and [styling ownership](../../openspec/specs/architecture/foundation/styling-ownership/spec.md) specifications; the [design-system skill](../../.agents/skills/design-system/SKILL.md) routes controls, tokens, themes and layouts to their owners, and its [theming](../../.agents/skills/design-system/references/theming.md) and [layouts](../../.agents/skills/design-system/references/layouts.md) references give the authoring method.

- Record visual requirements and reference evidence in the product’s OpenSpec change/specifications; link them from its contributor guidance. Specify concrete token values or compact CSS contracts, actual font/assets, section overrides, responsive composition and relevant interaction states. Record approximations and unresolved reference details explicitly; a desktop screenshot does not specify mobile or service behavior.
- Name raw palette values once as primitive tokens, map the shared semantic roles to them, and set component tokens where controls intentionally differ. Use product-owned tokens for recurring local decisions without promoting them to shared vocabulary until reuse warrants it.
- Compose layout in the product feature library with Tailwind utilities; keep product CSS to tokens, fonts and effects utilities cannot express clearly. Adjust shared controls by setting scoped token values, not by hardcoding properties those tokens own. Own a specialized composition when necessary instead of forcing a shared component to support product-specific layout switches.
- Inspect rendered styles and interaction states against the agreed design. Confirm section overrides stay scoped and independently built products do not import one another’s themes. Choose proportional browser evidence; a declared token or successful build alone cannot demonstrate visual fidelity.
- Before changing shared UI, inspect Nx consumers and their guidance; verify relevant existing rendering and behavior.

## Public pages and SEO

1. Classify the product's route families. Define which pages seek search discovery and which remain private/unlisted/previews. Do not infer indexability from a route being accessible without login.
2. For public-search pages, select native static generation or server rendering. Record that choice locally before implementation; ordinary client-only app scaffolding does not satisfy the initial-HTML contract.
3. Record product metadata, public-origin configuration, canonical routes, heading/content structure, applicable structured data and local performance budgets with the product owner. Generate discovery artifacts from the native route/content owner. Do not copy another product’s canonical domain.
4. Verify production output locally: primary HTML without JavaScript, descriptive metadata, crawlable links, correct status/redirects, sitemap membership and environment-specific indexing policy. Include responsive/image/font behavior and applicable local performance checks.
5. Keep previews noindex and private data authenticated. Search Console setup and observed production indexing are separate operational work; do not require live accounts for repository conformance.

No application currently serves public-search pages, and client-only application scaffolding is not the rendering template for a production marketing site. Verify implementation before claiming public-page behavior.

## Local discovery verification

Add the owning application’s `seo` target using [the shared tool](../../tools/seo/README.md); declare its Nx dependency on `seo`. Use native static inventory or a complete exported server route list. The product owns indexing intent, not a global score profile. Compare production canonicals against the configured public origin while fetching only loopback. Keep browser, privacy and editorial checks separate from mechanical discovery results.
