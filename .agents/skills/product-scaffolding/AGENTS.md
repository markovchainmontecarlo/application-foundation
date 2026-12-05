# product-scaffolding skill maintenance

Read [root guidance](../../../AGENTS.md), [Governance](../../../GOVERNANCE.md), and the owning generator's [routing](../../../tools/scaffolding/AGENTS.md) and [usage](../../../tools/scaffolding/README.md). The skill routes consumers; it owns no separate visual design or runtime.

Keep SKILL.md and generator behavior consistent. Verify with `npx nx run scaffolding:test`, `npx nx run scaffolding:smoke` and `npx nx run scaffolding:smoke-ui`. Validate skill frontmatter with the available skill-creator validator when editing it. Preserve explicit task scope and effect authorization.
