# Repository skills

Repository-owned skills live under `.agents/skills`: the [Application Foundation entry skill](../../.agents/skills/application-foundation/SKILL.md),
[design system](../../.agents/skills/design-system/SKILL.md),
[frontend development](../../.agents/skills/frontend-development/SKILL.md),
[product scaffolding](../../.agents/skills/product-scaffolding/SKILL.md) and
[themeable UI](../../.agents/skills/themeable-ui/SKILL.md), plus the generated
`openspec-*` skills described in the [root guidance](../../AGENTS.md#openspec). They are
tracked, editable routing; each authored skill's `AGENTS.md` owns its maintenance checks.

Agent hosts that support repository skills discover them in `.agents/skills`. Other
hosts must use their supported registration for these same source folders. Do not
maintain a second copy just to expose the same skill, and do not assume a session
merges duplicate names from another installed copy; verify the resolved path.

The repository depends on no external or personal skills. Reading or installing a
skill grants no provider, Git or deployment effects.
