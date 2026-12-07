# App feature routing

Read [root](../../../../../AGENTS.md) and the [product owner](../../../AGENTS.md). Screens render UI-owned models and hooks from data-access and compose layout with Tailwind utilities and semantic tokens; `npm run lint` rejects generated clients, global `fetch` and raw colors here.

The generated landing page is an anonymous Hello world with no shell. Mount signed-in screens inside `AccountGate` from `@application-foundation/shared-account` ([shared account](../../../../../libs/shared/account/AGENTS.md)); the API enforces product access independently of the UI.

For UI changes, follow the [design-system skill](../../../../../.agents/skills/design-system/SKILL.md): inspect and reuse applicable controls from `@application-foundation/shared-ui` before writing new markup. The product's theme lives in its web stylesheet; author layouts here and themes there with the skill's [layout](../../../../../.agents/skills/design-system/references/layouts.md) and [theming](../../../../../.agents/skills/design-system/references/theming.md) references.
