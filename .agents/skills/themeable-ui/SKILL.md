---
name: themeable-ui
description: Author or retrofit themeable interfaces by separating semantic visual tokens, component behavior, and page composition. Use when creating a reusable visual language, changing an app's look and feel, or making existing styling easier to retheme across repositories.
---

# Themeable UI

Work in the user's target repository, even when this skill is installed from another checkout.
Read the target's contributor guidance and affected design/component owners. The target owns its
requirements, styling and verification; this skill supplies an authoring method, not a prescribed
palette, component stack or page layout. It requires no Application Foundation generator or runtime dependency.

## Choose the change boundary

Distinguish a visual refresh, extraction of existing styling into tokens, structural redesign, and
user-selectable runtime themes. Implement the requested outcome; do not add a theme switcher,
persistence or alternate layouts merely to make source easier to restyle. Reconcile intentional
changes with the target's design authority. For an extraction, preserve the accepted current
appearance and behavior; existing defects do not become requirements by being copied into tokens.

Trace the actual stylesheet imports, cascade, shared primitives and local overrides before editing.
Find which declarations reach rendered elements, including native controls and styles outside the
shared library. Declared tokens and installed component libraries alone do not establish coverage.

## Separate the decisions

| Responsibility | Authoring approach |
| --- | --- |
| Recurring visual meaning | Product-owned semantic values for surfaces, text, borders, actions, typography, shape and density as needed |
| Control behavior | Reuse existing primitives and their keyboard, focus, disabled, invalid and pending behavior |
| Local treatment | Supported className/part/data-slot hooks and scoped CSS; section tokens inherit through ordinary CSS |
| Structure | Product-owned markup, hierarchy, responsive arrangement and scroll behavior |

Keep existing naming and native styling facilities when adequate. In CSS, let components consume
custom properties directly or through the existing utility mapping. Introduce only recurring,
meaningful decisions; unique image crops, grid relationships or decorative details may stay local.
Do not tokenize every number or build a universal layout schema. Shared primitives own their consumed
vocabulary and hooks; products own values and assets. Divergent composition need not become a shared
component variant.

Name tokens by meaning rather than current color. Two identical hex values may serve different roles;
one role may need different values on dark framing and light reading surfaces. Keep action/selection
accents distinct from focus, warning, failure, success and diff semantics where those roles differ.
Use scoped values for actual contexts, keeping foreground/background pairs coherent and native
color-scheme appropriate. Separate documents such as embedded previews do not inherit parent CSS.

For example, a panel might consume `--surface`, `--text` and `--border`, with a reading-area ancestor
supplying different values from the surrounding chrome. A control can consume `--action` and
`--action-text` in both contexts. These names illustrate roles, not a mandatory vocabulary. Check
where aliases resolve in the cascade; a child override must affect the property's actual consumer.

## Author or retrofit

For a new interface, choose coherent typography, palette, density, imagery and composition from the
requested intent or references. Supply actual font/image assets when needed; naming a font does not
load it. State approximations rather than inferring missing mobile layouts or behavior from a desktop
reference. Use the target's existing scaffold only when a new scaffold is needed.

For an existing interface, establish a rendered baseline for representative affected screens and
states. Move recurring values to the existing theme owner, or one narrow theme entry point when none
exists, then replace their actual consumers. Include dialogs, forms, menus, conversation and activity
surfaces where affected. Consolidate redundant overrides only after checking which rules currently
win. Preserve intentional section differences, independent product themes and unrelated work.

Keep layout changes explicit. Theme changes should preserve input values, focus behavior, selection,
scroll and ongoing work. Reuse component styling hooks; do not reach through private DOM structure or
replace working behavior merely to obtain different presentation. No new styling framework, theme
registry, synchronization mechanism or cross-repository source import is implied.

## Establish that restyling works

Inspect computed styles and actual desktop/narrow renders of the affected interface. Exercise relevant
focus, hover, selected, disabled, invalid and feedback states; check readable contrast, overflow and
scoped overrides. Use authenticated real screens when the target requires them. Representative fixtures
may prove visual states, but cannot prove authentication, persistence or execution outcomes.

When reusable theming is the outcome, temporarily apply contrasting values for the affected token
roles and verify that the intended consumers change while unrelated contexts remain independent.
A scratch override or existing browser tooling is enough; retain an alternate theme only when it is
part of the requested deliverable. Remove temporary probes without disturbing user changes. Tests
should assert rendered properties or meaningful behavior, not just the presence of variable names.

Run the target's required checks and relevant affected-consumer verification. Report the theme owner,
what can now change through tokens, what remains deliberate local/layout work, and the evidence and
limits. Source configuration, runtime theme selection and a complete redesign are different outcomes.
