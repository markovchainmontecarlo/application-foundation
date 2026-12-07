# Architecture lint plugin

Versioned source rules for layer ownership, transport boundaries and theme-color ownership, with optional tag-derived boundaries for Nx projects and a Stylelint rule for stylesheets. Lint proves only the static facts listed below; the [rule matrix](#rule-matrix) names the evidence for every other architecture guarantee.

## Usage

The root [eslint.config.mjs](../../eslint.config.mjs) spreads the policy once, and project-level configs spread the root config:

```js
import { architectureConfig } from '@application-foundation/eslint-plugin-architecture/nx';

export default [/* Nx base/typescript/javascript configs, ignores */, ...architectureConfig()];
```

The root [stylelint.config.mjs](../../stylelint.config.mjs) exports `architectureStylelintConfig()` from the same entrypoint, and root `npm run lint` runs `stylelint '{apps,libs}/**/*.css'` after the Nx lint targets have computed the project graph. Generated products' stylesheets are covered by that glob without registration.

The workspace consumes `@application-foundation/eslint-plugin-architecture@0.3.0` from this directory; external consumers install a local tarball without copying implementation:

```sh
npm pack ./tools/eslint-plugin-architecture
# In the consumer, using the produced absolute tarball path:
npm install --save-dev /absolute/path/application-foundation-eslint-plugin-architecture-0.3.0.tgz eslint@9.39.5 typescript-eslint@8.69.0 typescript@5.9.3
# Optional stylesheet rule:
npm install --save-dev stylelint@17.16.0
```

The supported tool line is Node 22.22+ on the 22 line, ESLint 9.39+ on the 9 line, optional Stylelint 17.16+ on the 17 line and optional Nx 23.2.0. Installed fixtures exercise Node 22.22.3, ESLint 9.39.5, typescript-eslint 8.69.0, TypeScript 5.9.3 and Stylelint 17.16.0. The package depends on `eslint-plugin-import` for its maintained `no-restricted-paths` rule; it provides rules/configuration, not a parser or typechecker. Consumer tests use the npm CLI that invoked the test script, require npm 12, and install outside the workspace so parent dependencies cannot mask missing packages. No registry destination is selected and local packing does not authorize publication. Nx consumers additionally install `nx@23.2.0 @nx/devkit@23.2.0 @nx/eslint-plugin@23.2.0` and compose the Nx flat presets as above. No Nx subscription is required.

Non-Nx consumers explicitly select the source locations that own presentation and pure domain behavior; the portable entrypoint never imports Nx or assumes Application Foundation directory names:

```js
import ts from 'typescript-eslint';
import { recommendedConfig } from '@application-foundation/eslint-plugin-architecture';

export default [
  { files: ['**/*.{ts,tsx}'], languageOptions: { parser: ts.parser }, plugins: { '@typescript-eslint': ts.plugin } },
  ...recommendedConfig({
    presentationFiles: ['src/ui/**/*.tsx'],
    styledFiles: ['src/ui/**/*.tsx'],
    domainFiles: ['src/domain/**/*.ts'],
    appFiles: ['src/main.tsx'],
    backendSourceRoots: ['server'],
    dataAccessFiles: ['src/data/**/*.ts'],
  }),
];
```

Omitted selections enable no source rule: portable configuration cannot infer architectural ownership. `dataAccessFiles` also enables `@typescript-eslint/explicit-module-boundary-types`, so register the typescript-eslint plugin (for example `...ts.configs.recommended`). The default export is the plugin for consumers composing their own flat config. The Nx entrypoint selects these locations from native tags instead. Stylesheets use the Stylelint plugin:

```js
// stylelint.config.mjs
export default {
  plugins: ['@application-foundation/eslint-plugin-architecture/stylelint'],
  rules: { 'architecture/color-ownership': true },
  overrides: [{ files: ['src/theme.css'], rules: { 'architecture/color-ownership': [true, { primitivePrefix: 'shop' }] } }],
};
```

`architectureConfig()` reads the native project graph cached by Nx and returns flat-config objects:

| Config object | Applies to | Effect |
|---|---|---|
| `architecture/module-boundaries` | `**/*.ts`, `**/*.tsx` | Native `@nx/enforce-module-boundaries` with buildable-library enforcement, permitted ESLint-config imports and constraints derived from tags |
| `architecture/presentation` | `*.tsx`/`*.jsx` in `platform:frontend` projects not tagged `type:data-access` or `type:api-client`; test files excluded | `architecture/no-transport-in-presentation` |
| `architecture/thin-app` | Source files in `type:app` projects; tests excluded | `architecture/thin-app` |
| `architecture/backend-layers`, `architecture/backend-relative-edges` | `src/**` of `type:api` projects; tests excluded | `architecture/backend-layers` and `import/no-restricted-paths` layer and own-public-entry zones |
| `architecture/data-access-contracts` | Source files in `type:data-access` projects; tests excluded | `architecture/ui-owned-contracts` and `@typescript-eslint/explicit-module-boundary-types` |
| `architecture/no-raw-color` | Source files in `platform:frontend` projects; tests excluded | `architecture/no-raw-color` |
| `architecture/pure-domain` | Source files in `type:domain` projects | `architecture/pure-domain` |
| `architecture/policy-integrity/<project>` | Files of a project without exactly one `scope:*`, `platform:*` and `type:*` tag | Fails the file with the missing metadata |
| `architecture/missing-project-graph` | Every linted file, only when no graph is readable | Fails the file instead of skipping boundary checks |

Project file globs use the workspace root as their `basePath`, so the same policy applies when `nx lint` runs ESLint from a project directory.

### Derived Nx constraints

Native project tags are the only policy input; there is no product list to edit.

- Each `scope:<name>` tag present in the graph may depend on `scope:<name>` and `scope:shared`. `scope:shared` may depend only on `scope:shared`.
- `platform:frontend` and `platform:backend` may depend on their own platform and `platform:neutral`.
- `type:domain` may depend only on `type:domain`.
- Layer direction by `type:` tag (`LAYER_CONSTRAINTS` in [policy.mjs](policy.mjs)):

| Type | Projects | May depend on |
|---|---|---|
| `type:app` | web and API applications | any layer allowed by scope/platform (composition only, see `thin-app`) |
| `type:feature` | product features, `shared-account` | `feature`, `ui`, `data-access`, `domain`, `util` |
| `type:ui` | `shared-ui`; optional product UI libraries | `ui`, `domain`, `util` |
| `type:data-access` | product data access | `api-client`, `domain`, `util` |
| `type:api-client` | generated product clients | `util` |
| `type:api` | product API libraries | `api`, `infrastructure`, `domain`, `util` |
| `type:infrastructure` | `shared-identity` | `infrastructure`, `domain`, `util` |
| `type:domain` | framework-free business rules, only when they exist | `domain` |
| `type:util` | neutral models/utilities | `util` |
| `type:tool` | repository tools | unconstrained by type |

Do not create empty UI or domain projects to satisfy the table. A project generated with a new `scope:` tag is protected on the next lint run. The scaffolding `product` and `product-ui` generators emit scope, platform and layer tags; they no longer edit the root ESLint config.

### Custom rules

Custom rules cover seams that project tags cannot express: generated transport inside a same-scope frontend project, external packages and Node built-ins, global network calls, layer directories inside one backend project, exported data-access contracts and literal colors. Relative edges between backend layers use the maintained `import/no-restricted-paths` rule. Core restricted rules can be composed by combining their option arrays with existing presets. The transport rule retains network checks alongside its existing import checks so JSX-only selection and locally bound names share one owner; thin-app groups package imports, named query hooks and Nest declarations under its composition invariant. Color checks additionally inspect nested class-helper arguments. These narrow additions avoid requiring portable consumers to reconstruct preset-specific option merging; they do not imply that native flat-config composition is impossible.

| Rule | Refuses | Allows |
|---|---|---|
| `architecture/no-transport-in-presentation` | In modules that render JSX: `@application-foundation/api-client/*`, paths containing `generated/`, `schema.d`, `openapi.json`; `openapi-fetch`, `axios`, `ky`, Node `http`/`https`/`http2`; `@nestjs/*`, `express`, `class-validator`, `class-transformer`; `drizzle-orm`, `drizzle-kit`, `pg` | Product data-access hooks/models, shared UI/account, React, React Router, React Hook Form, Zod, TanStack Query, the Better Auth React client, relative modules |
| `architecture/pure-domain` | The categories above plus React, React Router, React Hook Form, `@tanstack/*`, `@base-ui/*`, `better-auth`, `stripe` and `nodemailer` | Relative modules, platform-neutral Node built-ins such as `node:crypto`, framework-free libraries such as Zod |
| `architecture/no-transport-in-presentation` (network) | In modules that render JSX: global `fetch`/`XMLHttpRequest`, including `window.`/`globalThis.`/`self.` and statically named bracket access | Locally bound names; data-access hooks |
| `architecture/thin-app` | Generated transport, HTTP client and persistence imports; named `useQuery`/`useQueries`/`useInfiniteQuery`/`useSuspense*`/`useMutation` imports; Nest `@Controller`/`@Injectable` classes | `QueryClient`/`QueryClientProvider`, routes, layouts, `@Module` wiring, `toNodeHandler`/identity relay mounting, owned shutdown, configuration types |
| `architecture/backend-layers` | By the first directory below `src/`: `transport/` persistence, UI and generated transport; `application/` and `domain/` UI, Nest/Express/validation, generated transport, HTTP clients, persistence and provider SDKs; Nest controllers outside `transport/`; backend source outside a layer other than `src/index.ts` | `infrastructure/` and `composition/` packages; `node:crypto`; framework-neutral function/interface ports |
| `import/no-restricted-paths` (layer zones) | Relative imports: `domain` → any other layer; `application` → `transport`/`infrastructure`/`composition`; `transport` → `infrastructure`/`composition`; `infrastructure` → `transport`/`composition` | `composition` → every layer; inward imports of application ports and domain rules |
| `architecture/ui-owned-contracts` | Exported data-access declarations whose non-parameter types alias, annotate with, derive from (`typeof api…`, `import('…')`) or re-export generated transport types, including through local aliases | Generated DTO types as mapper parameters; private aliases; UI-owned models and hook result interfaces |
| `@typescript-eslint/explicit-module-boundary-types` (data access) | Exported functions without explicit return/parameter types, so inferred DTO results cannot become the public contract | Explicit UI-owned contracts |
| `architecture/no-raw-color` | Hex, named and functional colors and built-in palette utilities (`text-red-500`, `bg-white`) in `className`/`class`, `cn`/`clsx`/`cva`/`tv`/`twMerge` arguments and inline `style` literals, including arbitrary values/properties | Semantic utilities, `transparent`/`current`, `var()`/`color-mix()` of tokens, non-literal (user data) values, non-style strings |
| `architecture/color-ownership` (Stylelint) | Raw colors in any declaration or `@apply` utility, except primitive custom properties named `--<scope>-*` in the theme stylesheet (`src/styles.css` of frontend `type:app`/`type:ui` projects) and `--<id>-*` in a frontend project's skin stylesheet `src/styles/skins/<id>.css` | Semantic/component roles mapped with `var()`, keywords, token `color-mix()`, `url()` assets, Tailwind at-rules |
| `architecture/policy-integrity` | Any file whose policy could not be derived | — |

Checked import forms: `import` (including `import type`), `export … from`, `export * from`, `import x = require()`, type-level `import('x')`, and `import()`/`require()` with a string literal or expression-free template literal. A non-literal `import()`/`require()` argument is reported as unsupported rather than accepted.

Limits: the custom rules recognize the `@application-foundation/api-client/<product>` alias convention and generated-file paths, not arbitrary aliases. They check a module's own specifiers, so a non-JSX module that re-exports transport is not reported when a JSX module imports it. Workspace-project edges, including those through re-exporting modules, are governed by the native Nx rule. Thin-app checks target the listed constructs; other business logic in an app is review-owned. Contract checks inspect explicit exported bindings and public class fields/returns, while private fields and mapper parameters are permitted. They are syntactic: a type assembled indirectly (for example through an unexported helper's inferred return) is not traced, so mapper tests and the generated `rename-isolation.spec.ts` regression own semantic isolation. Color checks cover authored CSS, JSX class lists and inline style literals; image assets, `index.html` metadata (such as `theme-color`) and class strings assembled outside class helpers are out of scope. A product scope that equals a shared role prefix (for example `card`) could name a primitive like a semantic role; choose distinct product names. Import zones resolve relative paths with the Node resolver; TypeScript path aliases between layers of one project are not resolved.

## File-graph checks

ESLint and the Nx rule inspect one import or one project edge at a time. [Dependency Cruiser](https://github.com/sverweij/dependency-cruiser) checks the transitive file graph for the contracts that need it. This is repository configuration, not part of the portable package: [dependency-cruiser.mjs](dependency-cruiser.mjs) exports `dependencyCruiserConfig({ graph? })`, which derives its roots from the same `projectsFromGraph`/`derivePolicy` owner as `architectureConfig()`, and the root [.dependency-cruiser.mjs](../../.dependency-cruiser.mjs) default-exports it. The cached Nx target `eslint-plugin-architecture:lint-graph` runs `depcruise --config .dependency-cruiser.mjs --output-type err-long .` from the workspace root; root `npm run lint` runs it with the `lint` targets, so `npm run verify` and CI include it.

| Rule | Applies from | Refuses | Allows |
|---|---|---|---|
| `browser-no-server-runtime` | Source of `platform:frontend` projects; `*.spec.*`/`*.test.*`, any `*.config.*` file, `e2e/` and `test-setup` excluded (they run in Node) | Reaching, through any chain of runtime imports, a Node built-in (all `node:` specifiers, including prefix-only `node:sqlite`/`node:test`, and every bare `builtinModules` name, including internal modules) or a server-only package: `@nestjs/*`, `express`, `pg`, `drizzle-orm/node-postgres`, `nodemailer`, `dotenv`, `stripe`, and the `better-auth` root, `better-auth/plugins` and `better-auth/node` | `better-auth/react`, `better-auth/client` and `better-auth/client/plugins`; type-only imports; Node use in backend projects and in neutral files no browser source reaches |
| `no-build-output-import` | Source of every Nx project | Imports resolving into `dist/`, `out-tsc/` or `.nx/`, at the workspace root or inside a project | `@application-foundation/*` aliases and relative source paths |
| `no-runtime-cycles` | Source of every Nx project | A cycle whose every edge is a runtime import, including through barrels and across projects | Cycles closed by `import type` |
| `no-unresolvable-dependency` | Source of every Nx project | Runtime imports that cannot be resolved, which would hide the rest of the graph | `*.css`, `?url`/`?raw`/`?inline`/`?worker` asset specifiers and `virtual:` modules, which the bundler owns |

Semantics and limits:

- **Participation:** every Nx project root except the workspace root participates, so a generated product's projects under `apps/<name>/` are covered on its first run, wherever their roots sit. The CLI scans `.`; rules select participating sources with derived `from.path` patterns because Dependency Cruiser's `includeOnly`/`exclude` also drop edges into installed packages and build output. Files outside every Nx project are scanned but not checked. Without a readable Nx graph the configuration throws instead of running an empty policy.
- **Runtime graph:** `tsPreCompilationDeps: false` keeps only edges that survive TypeScript emit, so `import type`, `export type` and imports used only as types neither reach server code nor close cycles. `no-build-output-import` and `no-unresolvable-dependency` therefore also see runtime edges only; `npm run typecheck` owns type-only resolution. Resolution uses `tsconfig.base.json` paths, package `exports` with the `import`, `browser`, `require` and `default` conditions (no `types` condition, so declarations never stand in for the executed entry) and TypeScript/JavaScript/JSON extensions.
- **Traversal:** `node_modules`, `dist/`, `out-tsc/`, `.nx/` and `tmp/` are leaves: edges into them are checked, their internals are not followed. A package outside the server-only list that needs Node internally is not detected, and complete third-party browser compatibility is not claimed. Literal `import()`/`require()` specifiers are followed; computed specifiers are invisible to the graph (the ESLint source rules report non-literal imports where they apply). Generated `schema.d.ts` files are declarations and contribute no runtime edges. Stylesheet and asset imports are leaves.
- **Fixtures:** `fixtures/dependency-graph/` holds seeded violations and is excluded from the repository run; `dependency-graph.spec.mjs` cruises it with the installed CLI and a synthetic Nx graph.

## Verification

- `npm run lint` lints every project, including this plugin, with the derived policy, and runs `eslint-plugin-architecture:lint-graph`.
- `nx run eslint-plugin-architecture:test` runs the specs: rule fixtures through the real ESLint `Linter`, tag derivation and `basePath` behavior through `ESLint`, native boundary diagnostics through the root config after computing the workspace project graph, and the seeded file-graph cases through the installed Dependency Cruiser CLI (`dependency-graph.spec.mjs` asserts the exact violation set, the reported path, unresolved modules and diagnostics).
- `npx nx run scaffolding:smoke` seeds a generated feature file that reaches `node:fs` and a generated runtime cycle, and requires root lint to report both and then pass once they are removed.
- `lint-graph` caches on workspace TypeScript/JavaScript/JSON files (source, `tsconfig.base.json`, both configuration files and every `project.json`) excluding build and cache output, plus the installed `dependency-cruiser` and `nx` versions.

### Consumer checks

Installing the package never executes lint. Non-Nx consumers define `"lint": "eslint ."` and `"typecheck": "tsc --noEmit"` with an actual `tsconfig.json`, then execute `npm run lint` and `npm run typecheck` alongside their behavioral checks. Both commands are exercised in disposable consumers by `package-consumers.spec.mjs`. Nx consumers run their native Nx lint target so the graph is computed first; the standalone fixture explicitly computes its native graph with `@nx/devkit.createProjectGraphAsync` before invoking ESLint.

For this Application Foundation workspace, run `npm run lint` and `npm run typecheck`; `npm run verify` includes them and the architecture package tests. Root lint, typecheck, build and API generation discover every project's native targets, so generated products participate without registration; `npx nx run-many -t lint --projects=tag:scope:<product>` selects one product. Use `npx nx show project <name> --json` to confirm actual targets. Keep API generation prerequisites enabled. Build and Vitest alone do not execute lint or substitute for separate typechecking.

### Corrections and permitted cases

- **Presentation:** rejected `import { client } from '@application-foundation/api-client/demo'` in a JSX module; permitted `import { useItems } from '@application-foundation/data-access/demo'`. Move transport adaptation to the existing product data-access owner and render its UI-owned model/callbacks. This checks imports, not inferred hook types, meaningful mapping or authorization.
- **Pure domain:** rejected `import { eq } from 'drizzle-orm'`; permitted `import { randomUUID } from 'node:crypto'` and relative domain modules. Keep persistence/framework/provider calls with the existing API or data-access owner; a new service/repository layer is not prescribed.
- **Non-literal imports:** rejected `import(name)`/`require(name)` when the relevant rule applies; permitted `import('./known-module')`. Use a literal to make the dependency inspectable, then respect that dependency's owner.
- **Network calls:** rejected `fetch('/api/notes')` in a feature screen; permitted a data-access hook that calls the generated client. Move the request into the product data-access library.
- **Thin apps:** rejected `import { useQuery } from '@tanstack/react-query'` or an `@Controller()` class in an app; permitted `new QueryClient()`, routes and `@Module({ imports: [ProductApiModule] })`. Move screens and hooks into the feature/data-access libraries and controllers into the API library's `transport/`.
- **Backend layers:** rejected `import { Pool } from 'pg'` in `src/transport`, `import { Injectable } from '@nestjs/common'` in `src/application` and `../infrastructure/store` from `src/application`, direct `nodemailer`/`stripe` imports in transport, and an internal layer importing `../index`; permitted `better-auth/node` HTTP header adaptation and an application port (`export type NoteStore = …`) implemented in `src/infrastructure` and bound in `src/composition`. Return framework-neutral refusals from application code and map them to HTTP statuses in transport. One interface per class and empty `domain/` directories are not required.
- **Data-access contracts:** rejected `export type NoteView = components['schemas']['NoteDto']` and hooks with inferred results; permitted `export function toNote(dto: components['schemas']['NoteDto']): Note` and `export function useNotes(): UseQueryResult<Note[]>`. Declare a UI-owned model, map to it and annotate the hook.
- **Colors:** rejected `className="bg-[#234223] text-red-500"`, `style={{ color: 'red' }}` and `.card { background: #fff }`; permitted `bg-primary`, `style={{ color: user.color }}` and `--shop-forest: #326647; --primary: var(--shop-forest)` in the theme stylesheet. Name the raw value once as a product-qualified primitive and reference it through a semantic role.
- **Policy integrity (Nx):** missing or ambiguous scope/platform/type metadata or unsupported platform values fails at the file location. Correct the named project's `project.json` tags; if the graph is missing, run through Nx to compute it. Do not disable the boundary rule or create another registry.
- **Browser server runtime (graph):** rejected a feature file importing `@application-foundation/shared-x` whose source imports `node:fs`, or `import { betterAuth } from 'better-auth'` in browser code; permitted `better-auth/react` and `import type { Pool } from 'pg'`. The diagnostic lists the path from the browser file to the server module; move the server code into a `platform:backend` project reached over HTTP, switch to the package's browser entrypoint, or use `import type`.
- **Build output (graph):** rejected `import { x } from '../out-tsc/index.js'`; permitted the project's `@application-foundation/*` alias. Import source, never compiled output.
- **Runtime cycles (graph):** rejected `a.ts` ↔ `b.ts` value imports or a barrel member importing back through its barrel; permitted a back edge written as `import type`. Move the shared declaration into a module both import, or invert the dependency.
- **Unresolved imports (graph):** rejected an alias missing from `tsconfig.base.json`; permitted `import './styles.css'`. Fix the specifier, add the path alias or install the package.

ESLint reports each diagnostic's file, line and column. Rule metadata links to this maintained documentation; diagnostics name the intended correction. Custom source rules retain the alias/import coverage limits above. Review and behavioral tests remain necessary for semantic architecture claims.

## Rule matrix

Enforcement: **Nx lint** = native `@nx/enforce-module-boundaries` with derived constraints; **custom lint** = this plugin; **file graph** = Dependency Cruiser `lint-graph`; **runtime test** = executable tests in the owning project; **review** = manual review.

| Architecture constraint | Enforcement | Evidence |
|---|---|---|
| Products import only their own scope and shared capabilities; no cross-product private imports | Nx lint | `nx-boundaries.spec.mjs` cross-scope cases; `npm run lint` |
| Shared libraries depend only on shared libraries | Nx lint | `nx-boundaries.spec.mjs` shared-to-product case |
| Frontend and backend meet only through neutral code | Nx lint | `nx-boundaries.spec.mjs` platform case |
| Buildable libraries do not import non-buildable libraries | Nx lint | `nx-boundaries.spec.mjs` root-config `enforceBuildableLibDependency` check |
| New product scopes are protected without a second registry | Nx lint + custom config derivation | `policy.spec.mjs` derivation; `nx-boundaries.spec.mjs` root-config check |
| Presentation has no transport, generated client, backend DTO or ORM dependency | Custom lint (`no-transport-in-presentation`) + Nx platform and `type:feature` constraints | `rules.spec.mjs`; `nx-boundaries.spec.mjs` transport and layer cases |
| Presentation performs no direct network requests | Custom lint (`no-transport-in-presentation`) | `rules.spec.mjs` network cases |
| Frontend layer direction (feature → feature/ui/data-access; data-access → api-client; ui stays presentational) | Nx lint (type constraints) | `policy.spec.mjs`; `nx-boundaries.spec.mjs` layer cases |
| Applications compose and libraries implement | Custom lint (`thin-app`) for listed constructs + review for other logic | `rules.spec.mjs` (actual app bootstraps as positives); `nx-boundaries.spec.mjs` |
| Backend layer direction, own-public-barrel refusal and transport mail/payment delegation | Custom lint (`backend-layers`) + `import/no-restricted-paths` + Nx `type:api` constraint | `rules.spec.mjs`; `policy.spec.mjs` layered config; `package-consumers.spec.mjs`; `npm run test:e2e` through the `app` API |
| Data-access public contracts are UI-owned | Custom lint (`ui-owned-contracts`) + `explicit-module-boundary-types`; semantic mapping by tests | `rules.spec.mjs`; `apps/app/libs/frontend/data-access/src/rename-isolation.spec.ts`; mapper specs |
| Raw colors only as theme primitives (CSS, JSX, Tailwind) | Custom lint (`no-raw-color`) + Stylelint (`color-ownership`) | `rules.spec.mjs`; `stylelint.spec.mjs`; `nx-boundaries.spec.mjs` repository stylesheets |
| Pure domain has no React, Nest, HTTP, persistence or provider dependency | Custom lint (`pure-domain`) + Nx `type:domain` constraint | `rules.spec.mjs`; `policy.spec.mjs` |
| Browser source reaches no Node built-in or server-only package, transitively | File graph (`browser-no-server-runtime`); direct presentation imports also custom lint | `dependency-graph.spec.mjs`; `scaffolding:smoke` seed; `npm run lint` |
| Source imports workspace source, not build output | File graph (`no-build-output-import`); cross-project relative paths also Nx lint | `dependency-graph.spec.mjs`; `npm run lint` |
| No runtime import cycles | File graph (`no-runtime-cycles`) | `dependency-graph.spec.mjs`; `scaffolding:smoke` seed; `npm run lint` |
| Graph checks see every Nx project and every runtime import resolves | File graph (derived participation, `no-unresolvable-dependency`) | `dependency-graph.spec.mjs` derivation and unresolved cases; `npm run lint` |
| Generated OpenAPI/types are derived, never hand-edited, and fresh | Runtime check | Regeneration (`npm run api:generate`, product `api-generate`) and diff review |
| Server-side identity, product grant and owner-scoped record authorization (401/403/404) | Runtime test | Product API/database and browser suites |
| Product services never read the platform identity database | Runtime test + review | Database-role/integration tests; configuration review |
| Runtime request validation independent of TypeScript types | Runtime test | API validation tests |
| Reviewed migrations | Review | SQL review of generated migrations |
| Product-owned themes and layout; no deep selectors or shared brand values | Review + browser check (colors: lint above) | Rendered review; [styling ownership](../../openspec/specs/architecture/foundation/styling-ownership/spec.md) and [semantic tokens](../../openspec/specs/visual/theming/semantic-tokens/spec.md) specs |
| Noindex previews and public-page discovery | Runtime check | `npm run seo` / product `seo` target |
| Process-local memory is not durable state; no unrequested jobs, caches or queues | Review | Source review |

### Lint coverage and evidence classes

Each row separates rule **availability** (the rule exists), effective **selection** (the repository configuration applies it to the listed sources), executed **rejection** (a seeded violation fails through the real tool while its permitted counterpart passes) and **semantic** evidence beyond static analysis. Commands: `npm run test:architecture` runs the specs, `npm run lint` the effective configuration, `npx nx run scaffolding:smoke` the generated-product seeds.

| Contract (specification) | Availability | Selection and sources | Rejected / permitted (spec) | Semantic evidence |
|---|---|---|---|---|
| Scope, platform, domain and layer direction ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | Native `@nx/enforce-module-boundaries` | `architecture/module-boundaries`: all `*.ts`/`*.tsx`, tag-derived constraints | `nx-boundaries.spec.mjs`, `policy.spec.mjs`; generated-product lint in `scaffolding:smoke` | — |
| Presentation transport and network ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | `no-transport-in-presentation` | `architecture/presentation`: JSX modules of non-transport frontend projects | `rules.spec.mjs`, `nx-boundaries.spec.mjs`, `scaffolding:smoke` seed | Product browser suites |
| Applications compose ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | `thin-app` | `architecture/thin-app`: `type:app` sources | `rules.spec.mjs` (real app bootstraps as positives) | Review for other logic |
| Pure domain ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | `pure-domain` | `architecture/pure-domain`: `type:domain` sources | `rules.spec.mjs`, `policy.spec.mjs` | — |
| Backend layers ([backend layers](../../openspec/specs/architecture/foundation/backend-layers/spec.md)) | `backend-layers`, `import/no-restricted-paths` | `architecture/backend-layers`, `architecture/backend-relative-edges`: `type:api` `src/**` | `rules.spec.mjs`, `package-consumers.spec.mjs`, `scaffolding:smoke` seed | `npm run test:e2e` through the `app` API |
| Data-access contracts ([API and transport](../../openspec/specs/architecture/foundation/api-transport/spec.md)) | `ui-owned-contracts`, `explicit-module-boundary-types` | `architecture/data-access-contracts`: `type:data-access` sources | `rules.spec.mjs`, `scaffolding:smoke` seed | Generated `rename-isolation.spec.ts`, mapper specs |
| Raw colors and stylesheet color ownership ([styling ownership](../../openspec/specs/architecture/foundation/styling-ownership/spec.md), [semantic tokens](../../openspec/specs/visual/theming/semantic-tokens/spec.md)) | `no-raw-color`, Stylelint `color-ownership` | `architecture/no-raw-color`: frontend sources; root Stylelint `{apps,libs}/**/*.css` | `rules.spec.mjs`, `stylelint.spec.mjs`, `scaffolding:smoke` seeds | Rendered review |
| Policy integrity ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | `policy-integrity` | `architecture/policy-integrity/<project>`, `architecture/missing-project-graph` | `policy.spec.mjs`, `nx-boundaries.spec.mjs` | — |
| Portable consumers ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | Package entrypoints `.`, `/nx`, `/stylelint` | Installed tarball in disposable non-Nx and Nx consumers | `package-consumers.spec.mjs` | — |
| Browser reaches no server runtime ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | Dependency Cruiser `reachable` rule | `browser-no-server-runtime`: `platform:frontend` roots minus Node tooling | `dependency-graph.spec.mjs` (alias, relative, barrel, dynamic `import()`, `better-auth` root / browser entrypoints, type-only, backend and unreachable neutral Node use); `scaffolding:smoke` seed | Third-party internals not traversed |
| No build-output imports ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | Dependency Cruiser `path` rule | `no-build-output-import`: all Nx project roots | `dependency-graph.spec.mjs` (project-local `out-tsc`, root `dist` / source alias) | — |
| No runtime cycles ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | Dependency Cruiser `circular` rule on the runtime graph | `no-runtime-cycles`: all Nx project roots | `dependency-graph.spec.mjs` (two-file, barrel, new top-level project / `import type` back edge, non-project directory); `scaffolding:smoke` seed | — |
| Graph completeness ([module boundaries](../../openspec/specs/architecture/foundation/module-boundaries/spec.md)) | Dependency Cruiser `couldNotResolve` rule; Nx graph derivation | `no-unresolvable-dependency`: all Nx project roots; participation from `projectsFromGraph` | `dependency-graph.spec.mjs` (missing alias / bundler-owned `.css`, `?url`; derivation and missing-graph refusal) | Non-literal specifiers invisible; type-only references owned by typecheck |
