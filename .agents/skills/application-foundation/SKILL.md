---
name: application-foundation
description: Plan and build Application Foundation applications by routing to repository guidance, the design system, frontend development and product scaffolding. Use as the entry point for application work or questions about how these capabilities fit together.
---

# Application Foundation

Read the repository [AGENTS](../../../AGENTS.md), the [foundation overview](../../../docs/foundation.md) and the [capability index](../../../docs/capabilities.md). This skill explains and routes; it does not replace an owning skill or automatically authorize implementation, providers or deployment.

## How the pieces fit

| Piece               | Responsibility                                                                         |
| ------------------- | -------------------------------------------------------------------------------------- |
| Living specifications | Accepted requirements under `openspec/specs/`; start from the [foundation overview](../../../docs/foundation.md) |
| Active OpenSpec change | Canonical temporary scope, design, tasks, investigation and verification plan under `openspec/changes/` |
| Current source      | Implemented behavior, confirmed through native Nx metadata and executable checks |
| AGENTS / Governance | Discovery routing / repository policy                                                  |
| Nx generators       | Repeatable structure from explicit decisions; generated code is editable               |
| Shared capabilities | Reusable behavior with an owner; application data and intentional differences remain local |
| Initial `app` application | Generated starting point: anonymous Hello world landing page, protected profile endpoint, neutral theme; see its [owner](../../../apps/app-web/AGENTS.md) |

AI defines scope, business meaning, permissions, architecture decisions, visuals and meaningful verification. Nx generates wiring. Generated, implemented and independently verified are different states. Never claim one from another.

## Route the request

- **Specifications and planning:** follow [repository OpenSpec guidance](../../../AGENTS.md#openspec): explore, propose, update, apply, synchronize and verify through the installed OpenSpec skills. Keep continuing work in its active change; small slices do not create competing plans.
- **Screens and interactions in an existing application:** [frontend development](../frontend-development/SKILL.md).
- **Controls, design tokens, themes or layouts:** [design system](../design-system/SKILL.md). It routes to the owner and says what a change there affects.
- **New application or UI preview:** agree scope and module choices first. Create a new application with `npm run app:create -- "Title"`, which returns a running application; follow [product scaffolding](../product-scaffolding/SKILL.md) for a named application or a UI preview.
- **Theme creation or restyling an existing interface:** [themeable UI](../themeable-ui/SKILL.md) for the portable method, then the [design system](../design-system/SKILL.md) for this repository's token and theme owners.
- **A bounded feature:** find its existing application/module owner and applicable living specifications, inspect available capabilities and native Nx generators, then implement a vertical slice; use the repository OpenSpec process for substantial planned work and requirement changes. Do not create a new whole-application scaffold for a feature.
- **Architecture and token diagnostics:** use the [architecture rule matrix](../../../tools/eslint-plugin-architecture/README.md#rule-matrix) and `npm run lint` (Nx source checks plus Stylelint). Follow the reported correction through the existing owner; passing lint does not establish semantic mapping or behavior.
- **Shared changes:** inspect native Nx dependents, read affected consumer guidance and verify those consumers.

All routes preserve the repository’s [requirement and commit rules](../../../GOVERNANCE.md#requirement-changes-and-authority-commits). Choose one owner and follow it. A request to plan stops at a plan; generation does not imply provider or deployment permission.

## Typical requests

“Plan a gutter business application” → a plan of scope and module choices; scaffolding waits for a request to build.
“Build its screens” → existing scaffold plus AI-authored theme, shell layout and composition.
“Add a signed-in profile page to app” → frontend development, wrapping the screen in `AccountGate` and reusing shared controls through the design system.
“Make the primary color warmer” → design system, design tokens, at the application stylesheet.
