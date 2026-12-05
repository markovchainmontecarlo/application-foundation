# Components: find, reuse and change shared controls

**Owner:** [shared UI](../../../../libs/shared/ui/AGENTS.md) (`libs/shared/ui`, Nx project `shared-ui`, import `@application-foundation/shared-ui`).
**Requirements:** [semantic tokens](../../../../openspec/specs/visual/theming/semantic-tokens/spec.md) (“Shared primitives expose behavior, not brand”, “Theme changes propagate to shared controls”) and [styling ownership](../../../../openspec/specs/architecture/foundation/styling-ownership/spec.md) (“Feature code owns composition and shared UI owns controls”).

## Find a control

1. Read the public exports in [`libs/shared/ui/src/index.ts`](../../../../libs/shared/ui/src/index.ts). Only exported controls are supported for applications.
2. Open the control's source under [`libs/shared/ui/src/components/`](../../../../libs/shared/ui/src/components/) to see its variants and props. For example, `Button` exposes `variant` and `size` through `buttonVariants` in `button.tsx`, built on Base UI (`@base-ui/react`) with `class-variance-authority`.
3. Look at the existing consumer for usage in context: [`libs/shared/account/src/index.tsx`](../../../../libs/shared/account/src/index.tsx) composes `Button` and `Input` into `AccountForm`. It is the only importer in the repository; generated applications and `product-ui` previews start without one.

Account controls (`AccountGate`, `AccountForm`, `useAccountSession`) are exported from `@application-foundation/shared-account`; see [shared account](../../../../libs/shared/account/AGENTS.md).

## Use a control in an application

- Import it from `@application-foundation/shared-ui` in the application's feature library, not by relative path into `libs/shared/ui`.
- Choose an existing variant and size. Adjust layout around it (spacing, width, placement) with Tailwind utilities in the feature markup.
- Change its look through tokens, not class overrides: the application stylesheet sets the semantic roles and component tokens the control reads (see [design tokens](design-tokens.md)). An application-local class for a need tokens cannot express is acceptable when kept in the application stylesheet.
- Keep the control's own keyboard, focus, disabled and invalid behavior; do not reimplement it in feature code.

Checks: `npx nx lint <product>-feature`, `npm run lint`, and the application's own tests or browser checks (see [verification](verification.md)).

## Add or change a shared control

Do this only when no exported control fits and the behavior is reusable across applications; a one-off composition belongs in the application's feature library.

- `components.json` configures shadcn (style `base-nova`, Base UI) to write owned component source into `libs/shared/ui` with `@application-foundation/shared-ui` aliases. Treat generated source as owned code and review it.
- Shared controls consume semantic roles and component tokens through the Tailwind keys mapped in [`libs/shared/ui/src/styles.css`](../../../../libs/shared/ui/src/styles.css) (for example `bg-primary`, `rounded-control`, `h-control-height`). They contain no product values, raw colors or product branches.
- Export the control from `src/index.ts`.
- A change to an existing control reaches every importing project. The shared account library is the current importer, so the change reaches every screen that mounts `AccountGate` or `AccountForm`. Inspect dependents with `npx nx show projects --affected` or `npx nx graph`, and keep existing variants working.

Checks: `npm run verify` and the opt-in `npx nx run scaffolding:smoke-journey`, which renders `Button` and `Input` through `AccountGate` in a generated product; [scaffolding routing](../../../../tools/scaffolding/AGENTS.md) lists what it checks. No maintained check renders a control the account form does not use.
