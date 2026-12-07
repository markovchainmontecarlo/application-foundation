# Design tokens: change colors, type, shape and density

**Requirements:** [semantic tokens](../../../../openspec/specs/visual/theming/semantic-tokens/spec.md) owns the token contract (core semantic values, optional fallbacks, component tokens, scoped overrides). [Styling ownership](../../../../openspec/specs/architecture/foundation/styling-ownership/spec.md) owns where CSS may live. Read the requirement you are changing; this reference only routes.

## Where values live

| Layer | Owner | Example (from `apps/app/web/src/styles.css`) |
| --- | --- | --- |
| Palette primitives (the only raw colors) | The application stylesheet `apps/<product>/web/src/styles.css`, or a skin file `src/styles/skins/<name>.css` in the same project (see [theming](theming.md)) | `--app-blue-600: #2f5fd0;` |
| Core semantic roles | Same owner, referencing its primitives | `--primary: var(--app-blue-600);` |
| Component tokens (control radius, height and inline padding) | Same owner | `--control-radius: 0.5rem;` |
| Application breakpoints | An `@theme` block in the application stylesheet, when the application needs its own | `--breakpoint-narrow: 761px;` |
| Mapping roles and component tokens to Tailwind keys, with fallbacks for optional roles | [`libs/shared/ui/src/styles.css`](../../../../libs/shared/ui/src/styles.css) `@theme inline` | `--color-muted: var(--muted, var(--secondary));`, `--spacing-control-height: var(--control-height, 2rem);` |

Shared UI declares no palette. It maps the semantic roles an application supplies and derives optional roles and component-token defaults through `var()` fallbacks, so an application that declares only the core roles still renders every control.

Feature markup uses the mapped Tailwind utilities (`bg-primary`, `text-muted-foreground`, `border-border`, `rounded-control`). It does not declare custom properties or raw colors.

## Change an application's value

1. Edit the primitive or role in `apps/<product>/web/src/styles.css`. Add a new color as a `--<product>-*` primitive and point the role at it.
2. Change every mode block that sets the role: the light `:root` block, the `prefers-color-scheme: dark` block and any attribute-scoped alternative theme (see [theming](theming.md)).
3. For a section with different colors, override the semantic roles on a wrapper scope so shared controls inside inherit them (requirement “Section overrides inherit through scoped tokens”).

Effect: only that application. Checks: `npm run lint` (Stylelint color ownership and ESLint raw-color rules) and a rendered review of the affected screens in light and dark modes.

## Change a shared mapping or fallback

Edit `libs/shared/ui/src/styles.css` only to add a new semantic or component token to the contract, or to change a default every application without its own value inherits. Applications that set the token are unaffected; applications relying on the fallback change. A new required core role needs every application to supply it, which is a requirement change through OpenSpec.

Checks: `npm run verify`, the opt-in `npx nx run scaffolding:smoke-journey` (renders the account form's shared controls; see [scaffolding routing](../../../../tools/scaffolding/AGENTS.md)), `npx nx run scaffolding:smoke-ui` for the preview stylesheet, and a rendered review of every consuming application.

## Diagnostics

`npm run lint` rejects raw colors outside qualified primitives in frontend source (`architecture/no-raw-color`) and stylesheets (Stylelint `architecture/color-ownership`). The [architecture rule matrix](../../../../tools/eslint-plugin-architecture/README.md#rule-matrix) lists covered constructs, permitted cases and limits. Passing lint does not prove the semantic mapping is right; look at the rendered result.
