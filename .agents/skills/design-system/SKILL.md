---
name: design-system
description: Find, reuse and change Application Foundation's shared controls, design tokens, themes and application shell layouts through their existing owners. Use when building or restyling application UI, adding or changing a button, input or other control, changing colors, typography, radius or spacing tokens, authoring or editing an application theme, dark mode or alternative theme, or authoring an application shell layout.
---

# Application Foundation design system

The design system is existing source, not a separate package or registry. Shared controls and the semantic-token mapping live in `libs/shared/ui` (imported as `@application-foundation/shared-ui`); each application's stylesheet `apps/<product>/web/src/styles.css` owns its palette, semantic roles and component tokens; feature markup owns page composition and any application shell with Tailwind utilities. Requirements are in the living specifications linked from each reference; this skill routes to them and does not restate them.

Read the repository [AGENTS](../../../AGENTS.md) and the closest application or library `AGENTS.md` first.

## Choose the reference

| Task | Read |
| --- | --- |
| Use an existing control in a screen, or add/change a shared control | [Components](references/components.md) |
| Change a color, font, radius, spacing or control-size value | [Design tokens](references/design-tokens.md) |
| Author or change an application theme, dark mode or an alternative theme | [Theming](references/theming.md) |
| Arrange a page or author an application shell layout | [Layouts](references/layouts.md) |
| Decide which checks prove a design-system change | [Verification](references/verification.md) |

## Starting point

Generated applications, including the initial `app`, import `libs/shared/ui/src/styles.css` from their stylesheet and declare neutral `--<product>-*` primitives, semantic roles, component tokens and a `prefers-color-scheme: dark` block. They ship no application shell: the landing page is a single `<main>`. `product-ui` previews follow the same stylesheet pattern in `apps/<name>/web/src/styles.css`, without a dark block.

## Rules that hold everywhere

- Reuse an exported control before writing a new one; an ordinary screen should not need new control CSS.
- Raw colors live only in product-qualified palette primitives (`--<product>-*` in the application stylesheet, or `--<name>-*` in a skin file `src/styles/skins/<name>.css`) at the theme owner; semantic roles, component tokens and feature markup reference them. `npm run lint` enforces this.
- A change in `libs/shared/*` reaches every application that imports it. Inspect consumers with Nx and verify them.
- Keep IDs, CSS custom property names, data attributes and storage keys unchanged unless the task explicitly includes a migration; saved preferences and tests depend on them.

For the portable authoring method (separating meaning, behavior and composition when restyling), use [themeable UI](../themeable-ui/SKILL.md). For screens and data flow, use [frontend development](../frontend-development/SKILL.md).
