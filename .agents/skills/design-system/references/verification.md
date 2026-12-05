# Verification for design-system changes

Choose checks by what the change can affect. The [root AGENTS verification table](../../../../AGENTS.md#setup-and-verification) and the [verification specification](../../../../openspec/specs/architecture/foundation/verification/spec.md) own the full list; this page maps design-system changes to them.

| Change | Run | What it proves | What it does not prove |
| --- | --- | --- | --- |
| Any frontend or stylesheet edit | `npm run lint` | Nx module boundaries, presentation import rules, raw-color ownership in source and CSS (ESLint and Stylelint), file-graph rules | That a token maps to the intended role or that the page looks right |
| Application feature markup or shell | `npx nx lint <product>-feature`, plus the application's `build`/`typecheck` targets | The feature compiles and follows its boundaries | Interactions and rendering |
| Shared control or shared mapping | `npm run verify`; opt-in `npx nx run scaffolding:smoke-journey` | API generation, lint, typecheck, Vitest, architecture tests and builds of every project; the journey renders the account form's `Button` and `Input` and checks the token propagation listed in [scaffolding routing](../../../../tools/scaffolding/AGENTS.md) | Other controls, variants, sizes or tokens; visual results |
| The `product-ui` preview template | `npx nx run scaffolding:smoke-ui` (needs Playwright Chromium) | A disposable generated preview builds, lints and renders its routes on the shared stylesheet mapping | Shared controls, which the preview does not import; the design of any existing application |
| The initial `app` landing page or API | `npm run test:e2e` with local services and migrations | The anonymous Hello world without shell or login, the 401 profile response, and identity grant behavior through the app API | Signed-in screens and visual design |
| A generated product template | `npx nx run scaffolding:smoke`, or the opt-in `scaffolding:smoke-journey` for the `AccountGate` profile and sign-out journey | Generated output builds, typechecks and lints; the journey drives real identity in a disposable product | The design of a product built from it |
| Theme or shell appearance | Rendered review in a browser at desktop and phone widths, in light and dark modes and every alternative theme you changed | What you inspected: computed token values, contrast, focus rings, landmarks, overflow | Anything not inspected; there is no automated visual-baseline suite |

After a shared change, find consumers with `npx nx show projects --affected` or `npx nx graph` and run their checks. Report checks you could not run and their prerequisite (for example Playwright Chromium or local PostgreSQL).
