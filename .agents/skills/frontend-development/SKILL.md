---
name: frontend-development
description: Build and change screens and interactions in an existing Application Foundation application. Use for new or changed pages, forms, lists, signed-in screens, client-side state and data loading in the initial app, a generated application or a product-ui preview, routing controls, tokens, themes and layouts to the design system.
---

# Application Foundation frontend development

Work in the product's owned source. Read the root [AGENTS](../../../AGENTS.md), the product owner (`apps/<product>-web/AGENTS.md`; `apps/<name>/AGENTS.md` for a `product-ui` preview) and the closest library `AGENTS.md`. For a new product use [product scaffolding](../product-scaffolding/SKILL.md) instead.

## Where the code goes

| Concern | Owner |
| --- | --- |
| Bootstrap and routes | `apps/<product>-web/src/` (`apps/<name>/src/` for a `product-ui` preview); composition only |
| Screens, interactions and page layout | `libs/<product>/frontend/feature/src/` |
| Data loading and mapping generated transport to UI-owned models | `libs/<product>/frontend/data-access/src/` (functional products) |
| Generated OpenAPI client | `libs/<product>/frontend/api-client/`; regenerate with `npm run api:generate`, never hand-edit |
| Controls, tokens, themes and shell layouts | The owners named by the [design system](../design-system/SKILL.md) |
| Signed-in gating | `AccountGate` from `@application-foundation/shared-account` around signed-in screens; the API enforces the product grant independently |

Presentation consumes UI-owned models, hooks and callbacks from data-access. It does not import the generated client, call global `fetch`, or use backend DTO/ORM types; `npm run lint` rejects these in feature modules (see the [architecture rule matrix](../../../tools/eslint-plugin-architecture/README.md#rule-matrix)). Backend changes belong to the product's API library and regenerate the client; follow the root AGENTS repository architecture.

## Build a screen

1. Find the existing screen or the nearest sibling in the feature library and follow its structure.
2. Reuse controls from `@application-foundation/shared-ui`; see [components](../design-system/references/components.md). Place the screen in the application's shell, or author one through [layouts](../design-system/references/layouts.md) when the application has none.
3. Compose layout with Tailwind utilities and the semantic utilities (`bg-card`, `text-muted-foreground`, `border-border`). Do not add raw colors or new custom properties in feature code; change values at the theme owner ([design tokens](../design-system/references/design-tokens.md)).
4. Get data through a data-access hook that returns a UI-owned shape; add or extend the mapper there when the API changes.
5. Keep accessible names, labels, focus and keyboard behavior; shared controls supply their own, and composed markup must not break them.

For a restyle of an existing interface, use [themeable UI](../themeable-ui/SKILL.md) for method and the design system for this repository's owners. Product-specific behavior without a living specification is described by current source and the product AGENTS; put accepted new requirements in an OpenSpec change.

## Verify

- `npx nx lint <product>-feature` and the product's `build` and `typecheck` targets while working; `npm run lint` before finishing (Stylelint and the file graph are not in project lint).
- `npm run verify` for shared or cross-product changes.
- Browser checks: `npm run test:e2e` covers the initial `app` landing page and identity behavior through its API, with the prerequisites in the root AGENTS; `product-ui` previews have their own `test-ui` target. Check `npx nx show project <product>-web` for an application's targets; signed-in screens need application-owned browser tests.
- Add a test for the interaction you changed when the existing suite does not cover it. Report checks you could not run and why.
