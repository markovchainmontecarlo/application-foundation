# Theming: author an application theme

An application's theme is its stylesheet, `apps/<product>-web/src/styles.css` (`apps/<name>/src/styles.css` for a `product-ui` preview). It imports the shared mapping in [`libs/shared/ui/src/styles.css`](../../../../libs/shared/ui/src/styles.css) and supplies values; there is no theme registry or shared theme catalogue. [`apps/app-web/src/styles.css`](../../../../apps/app-web/src/styles.css) is the generated neutral starting point.

**Requirements:** [semantic tokens](../../../../openspec/specs/visual/theming/semantic-tokens/spec.md) (“Products supply the core semantic values”, “Products own themes, layout and composition”, “Reusable visual decisions are tokens”, “Section overrides inherit through scoped tokens”, “Theme declarations are not blanket exemptions”) and [styling ownership](../../../../openspec/specs/architecture/foundation/styling-ownership/spec.md).

## Author the theme

Work in this order inside the application stylesheet; [design tokens](design-tokens.md) lists each layer's owner and Tailwind mapping.

1. **Primitives.** Name every raw color once as a product-qualified primitive in `:root`: `--<product>-<name>` (for example `--app-blue-600`). Primitives are the only declarations that hold raw colors; name them by palette, not by role.
2. **Semantic roles.** Map the core roles (`--background`, `--foreground`, `--card`, `--primary`, `--primary-foreground`, `--secondary`, `--muted-foreground`, `--destructive`, `--border` and the rest the shared mapping reads) to primitives with `var()`. Keep foreground/background pairs readable. Set `--font-body`, `--font-heading`, `--heading-weight` and `--radius` here too; load any named font as an actual asset.
3. **Component tokens.** Set `--control-radius`, `--control-height`, `--control-padding-inline` where the application's controls intentionally differ from the shared defaults.
4. **Dark mode.** Reassign the semantic roles, not the primitives, in a `@media (prefers-color-scheme: dark) { :root { … } }` block. Add any dark-only colors as further primitives in the light `:root` block.
5. **Sections.** For a region with different colors, override the semantic roles on a wrapper selector; shared controls inside inherit them.

Keep the stylesheet to tokens, fonts and the few effects utilities cannot express clearly; layout belongs in feature markup ([layouts](layouts.md)).

## Alternative themes

When the application offers more than one theme, scope each alternative to an attribute the application owns, for example `[data-theme="ocean"] { --primary: var(--app-ocean-600); … }`, and set that attribute from the application (on `<html>` or a wrapper). Each block reassigns the same semantic roles; if the alternative also has a dark variant, add a matching block inside the dark media query. Persisting a person's choice is application behavior: specify it before adding storage, and treat any storage key as persisted user data.

## Skin files

An application with several full palettes can keep each in its own file, `apps/<product>-web/src/styles/skins/<name>.css`, imported from `src/styles.css`. Stylelint derives a skin's primitive prefix from its file name: `skins/<name>.css` may declare raw colors only as `--<name>-*` primitives (see `color-ownership` in the [rule matrix](../../../../tools/eslint-plugin-architecture/README.md#rule-matrix)). Scope each skin's role assignments to its own attribute, as for alternative themes. No application currently ships skin files.

## Checks

`npm run lint` (primitive naming and color ownership in CSS and JSX). Then review the rendered screens in every mode and theme you changed: computed colors of shared controls, focus rings, contrast and section overrides. A declared token or passing lint does not establish visual fidelity. See [verification](verification.md).
