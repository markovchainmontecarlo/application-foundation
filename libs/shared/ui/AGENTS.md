# shared-ui contributor routing

Product features import reusable controls from `@application-foundation/shared-ui`; [the public exports](src/index.ts) list the available components. Inspect and reuse applicable controls before creating new ones. The [design-system skill](../../../.agents/skills/design-system/SKILL.md) explains how to [use or change a control](../../../.agents/skills/design-system/references/components.md) and [change tokens](../../../.agents/skills/design-system/references/design-tokens.md).

Read [root guidance](../../../AGENTS.md), the [semantic tokens](../../../openspec/specs/visual/theming/semantic-tokens/spec.md) and [styling ownership](../../../openspec/specs/architecture/foundation/styling-ownership/spec.md) specifications. Shared controls consume semantic roles and component tokens (`--control-radius`, `--control-height`, `--control-padding-inline`) and contain no product values or branches; products supply values and layouts.

The shared stylesheet declares no palette. Products supply the semantic roles and component tokens; [`src/styles.css`](src/styles.css) maps them to Tailwind keys and derives optional roles and component defaults through `var()` fallbacks. Run `npm run lint` for CSS and JSX diagnostics; see the [rule matrix](../../../tools/eslint-plugin-architecture/README.md#rule-matrix) for supported constructs.

`Button` reads `--control-height` and `--control-padding-inline` at its default size and `--control-radius` at every size. Its `xs`, `sm`, `lg` and icon sizes use fixed heights and padding, and its font size and weight are fixed. `Input` reads `--control-height`, `--control-padding-inline` and `--control-radius`; its font size is fixed.

Verification: run `npm run verify`, `npm run test:e2e` and the opt-in `npx nx run scaffolding:smoke-journey`, which renders the account form's `Button` and `Input` in a generated product; [scaffolding routing](../../../tools/scaffolding/AGENTS.md) lists what it checks. `npx nx run scaffolding:smoke-ui` checks a generated preview built on the shared stylesheet mapping; the preview imports no shared control.
