---
name: product-scaffolding
description: Scaffold a new Application Foundation product with the Nx generators and finish the generated source. Use to create an authenticated React/Nest product (@application-foundation/scaffolding:product) or an independently themed marketing, login and dashboard preview (@application-foundation/scaffolding:product-ui), and to complete what generation leaves to the product.
---

# Application Foundation product scaffolding

Work in the Application Foundation repository. Read its root AGENTS.md, the [new-product procedure](../../../docs/operations/new-product.md) and the generator [usage](../../../tools/scaffolding/README.md); [scaffolding routing](../../../tools/scaffolding/AGENTS.md) owns generator composition and checks. These links resolve from this repository-owned skill; do not recreate the tooling in another repository.

For a new application, run `npm run app:create -- "Title"`: it returns a running application prepared ahead of time with this generator, and `npm run app:start -- <id>` runs it again later. Use the generators below directly for a named product or a UI preview. Generation is for new products only. For an existing product, work in its owned files through [frontend development](../frontend-development/SKILL.md); never delete accepted work to rerun generation.

## Choose the generator

| Need | Generator | Result |
| --- | --- | --- |
| Named product with an API and its own database, with accounts when it needs them | `@application-foundation/scaffolding:product` | React/Vite web with an anonymous Hello world landing page and no shell, NestJS API with a protected profile endpoint, product-owned PostgreSQL/Drizzle database, shared Better Auth identity when it has accounts, neutral theme stylesheet |
| Themed preview screens without backend | `@application-foundation/scaffolding:product-ui` | React/Vite app with marketing, login and dashboard screens and its own stylesheet theme; noindex, no identity or persistence |

## Divide the work

**AI defines intent and design.** Agree accepted scope with the user and leave discovery candidates explicit. Reuse shared behavior where it fits; products can have entirely different layouts and styles.

**Nx generates mechanics.**

```bash
npx nx generate @application-foundation/scaffolding:product --name=workshop --webPort=4450 --apiPort=4451 --dry-run
npx nx generate @application-foundation/scaffolding:product-ui --name=client-name --port=4480
```

Choose free ports from existing app configs/listeners. Use `--dry-run` when reviewing destination changes is useful. Generation creates app/library routing, the product theme stylesheet, crawler policy, contributor routing and verification targets, and refuses existing destinations. After `product`, run `npm run app:start -- <name>`, which creates the product's database when missing and serves it; the generated web `AGENTS.md` covers migrations and, for products with accounts, identity and access, as described in the [usage](../../../tools/scaffolding/README.md).

## Finish the product, not the boilerplate

- `apps/<name>/src/main.tsx` (`<name>-web` for `product`): bootstrap and routing only.
- `apps/<name>/src/styles.css` (`apps/<name>-web/src/styles.css` for `product`): replace the neutral starting values with the brand's `--<name>-*` primitive palette, map the shared semantic roles to it, and set component tokens (control radius, height, inline padding), the dark-mode roles and any product breakpoints. Keep only tokens, fonts and effects utilities cannot express clearly; do not copy shared primitive implementations or hardcode properties those tokens own. The design system's [theming](../design-system/references/theming.md) reference gives the method.
- `libs/<name>/frontend/feature/src/`: author distinct page compositions with Tailwind utilities for layout, sample fixtures and interactions, reusing shared controls. A `product` starts with an anonymous Hello world page and no shell: author any shell as a layout route ([layouts](../design-system/references/layouts.md)) and wrap signed-in screens in `AccountGate`. Generated placeholders are not finished screens.
- `apps/<name>/public/`: local assets with meaningful alternatives; record source/license and illustrative status when relevant. Use `cp` for identical supplied assets/configuration rather than rewriting them.
- Product routing: put the agreed scope and concrete design in the product’s OpenSpec change/specifications; replace scaffold placeholders in product AGENTS.md with ownership, commands and links to those requirements. Generation does not turn proposed client features into accepted requirements.

Keep preview/sample data visibly distinct from persisted data. Do not simulate successful authentication or external submission. A real account flow uses the `product` generator or composes existing shared identity/account capabilities. UI previews are noindex; public-search marketing requires static/server-rendered content and the existing SEO contract before publication.

## Verify and deliver

```bash
npx nx run-many -t build,typecheck,lint,seo,test-ui -p client-name
npx nx lint client-name-feature
npx nx serve client-name
```

For a `product`, serve it with `npm run app:start -- <name>` and run the commands listed in the [usage](../../../tools/scaffolding/README.md) (`api-generate`, `build`, `typecheck`, `lint`, `seo`, `prune`). Run root `npm run lint` as well: it includes Stylelint over generated themes in addition to Nx source checks. See the [architecture rule matrix](../../../tools/eslint-plugin-architecture/README.md#rule-matrix) for token diagnostics and permitted cases.

Stop the preview server before `test-ui`, which owns its configured port. Screenshots are in `test-results/<name>/`. Inspect desktop/mobile screenshots and repair visual issues; generated route tests only prove basic rendering/overflow. Add checks for the actual requested interactions. Report working routes and remaining integration gaps accurately. Commit/push/deploy only within the user's authorized scope.
