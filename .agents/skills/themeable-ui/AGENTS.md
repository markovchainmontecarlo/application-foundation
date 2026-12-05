# Themeable UI skill maintenance

Read [root guidance](../../../AGENTS.md), [Governance](../../../GOVERNANCE.md) and
[shared UI routing](../../../libs/shared/ui/AGENTS.md).

This skill owns portable authoring guidance. Keep its consumer entry point self-contained and usable
in another target repository without importing Application Foundation's stack, generator, paths or requirements.
Application Foundation token, theme and layout owners are routed by the [design system](../design-system/SKILL.md);
generated product setup is in [product scaffolding](../product-scaffolding/SKILL.md).
Maintain callers in the [Application Foundation router](../application-foundation/SKILL.md) and capability/discovery guidance when its scope changes.

Validate frontmatter with the available skill-creator validator.
Check routing links and review both a new-product and existing-app use case for scope preservation.
Examples are guidance; no separate runtime, design authority or generator is owned here.
