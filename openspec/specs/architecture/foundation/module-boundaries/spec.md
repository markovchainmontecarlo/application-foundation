# architecture/foundation/module-boundaries Specification

## Purpose

Defines how ownership and dependency direction are derived from native Nx project tags and enforced by lint, so that products stay independent and frontend, backend and domain code stay in their layers.

## Requirements

### Requirement: Applications compose and libraries implement

Product applications SHALL contain bootstrap, routing, configuration and theme composition; product behavior SHALL live in the product's libraries, and shared capabilities SHALL live in `scope:shared` libraries.

#### Scenario: Adding a product screen

- **WHEN** a contributor adds a product screen
- **THEN** the screen lives in the product's feature library and the app only routes to it

Application source SHALL contain bootstrap, route/provider wiring, configuration and top-level layout composition. Checks SHALL reject application-owned controllers, persistence/HTTP/generated transport clients, named useQuery/useMutation imports and Nest Controller/Injectable declarations, while allowing framework bootstrap and module wiring. Semantic business logic not reliably detectable remains review-owned and SHALL be documented as such.

#### Scenario: Valid app composition

- **WHEN** an application composes routes, providers and imported feature screens
- **THEN** lint permits it; an application-owned controller or transport client is rejected

### Requirement: Every project declares its policy tags

Every Nx project SHALL carry exactly one `scope:` tag, one `type:` tag and one `platform:` tag (`frontend`, `backend` or `neutral`). Lint SHALL fail any file of a project that lacks them, and SHALL fail rather than skip boundary checks when no project graph is readable.

#### Scenario: Project missing a platform tag

- **WHEN** a project has a `scope:` tag but no `platform:` tag
- **THEN** `npm run lint` fails for that project's files and names the missing metadata

### Requirement: Scope boundaries derive from tags

A `scope:<product>` project SHALL depend only on its own scope and `scope:shared`; `scope:shared` SHALL depend only on `scope:shared`. A new scope SHALL be protected without editing any product list.

#### Scenario: Cross-product import

- **WHEN** a library in one product scope imports a library in another product scope
- **THEN** lint reports a module-boundary violation

### Requirement: Platform and domain boundaries derive from tags

`platform:frontend` and `platform:backend` projects SHALL depend only on their own platform and `platform:neutral`, and `type:domain` projects SHALL depend only on `type:domain` projects.

#### Scenario: Frontend imports backend

- **WHEN** a frontend library imports a backend library
- **THEN** lint reports a module-boundary violation

### Requirement: Presentation imports no transport or backend code

Modules that render JSX in frontend projects, other than data-access and API-client layers, SHALL NOT import generated API clients or schemas, HTTP clients, NestJS or Express, server validation libraries, or ORM and database drivers.

#### Scenario: Feature screen imports a generated client

- **WHEN** a feature `.tsx` module imports `@application-foundation/api-client/<product>`
- **THEN** lint reports `architecture/no-transport-in-presentation`

### Requirement: Domain code is framework-free

Source in `type:domain` projects SHALL NOT import UI frameworks, routing, query, form, authentication, payment, mail, HTTP, backend framework or persistence packages. Framework-free libraries and platform-neutral Node built-ins SHALL remain permitted.

#### Scenario: Domain imports React

- **WHEN** a `type:domain` module imports React
- **THEN** lint reports `architecture/pure-domain`


### Requirement: Architecture enforcement is consumable without source copying

The maintained architecture rules and recommended configuration SHALL be consumable as a versioned npm package without copying their implementation into each consumer. The package SHALL compose existing maintained rules where they meet the accepted constraint and SHALL NOT require an Nx Enterprise subscription.

#### Scenario: Installed consumer

- **WHEN** a disposable consumer installs the locally packed package and selects its configuration
- **THEN** a supported violation produces the same rule diagnostic as the maintained rule fixture without a copied rule implementation

### Requirement: Portable rules do not require Nx

Portable source rules SHALL be usable independently of Nx. Nx-specific configuration SHALL derive project boundaries from native Nx metadata and SHALL remain explicitly selected by Nx consumers.

#### Scenario: Non-Nx consumer

- **WHEN** a non-Nx fixture loads the portable configuration
- **THEN** it can lint supported source without an Nx project graph or Nx-specific runtime import

#### Scenario: Nx consumer

- **WHEN** an Nx fixture selects the Nx configuration and introduces a forbidden cross-scope dependency
- **THEN** the existing native boundary policy reports the dependency without a second project registry

### Requirement: Custom diagnostics explain the correction

Custom rule diagnostics SHALL identify the source location and violated constraint, describe the intended owner or correction, and provide maintained documentation with allowed and rejected examples. Guidance SHALL prefer existing owners over prescribing new abstractions. Static checks SHALL document their coverage limits.

#### Scenario: Transport imported by presentation

- **WHEN** a JSX presentation file imports a prohibited generated API client
- **THEN** the diagnostic identifies the import location and directs the author to the existing product data-access boundary
- **AND** the rule documentation distinguishes import detection from semantic mapping correctness

### Requirement: Frontend layer directions are enforced

Native Nx constraints SHALL enforce feature dependencies on feature/UI/data-access, data-access dependencies on API-client and neutral utilities/models, and UI dependencies on shared or same-product UI/neutral utilities/models rather than feature/data-access/API-client. Product library layers SHALL be unambiguous in native metadata.

#### Scenario: Reverse frontend edge

- **WHEN** data-access imports a feature library
- **THEN** lint rejects the dependency with the responsible boundary

### Requirement: Presentation network bypasses are rejected

Presentation modules SHALL NOT directly perform network requests through global fetch, XMLHttpRequest or recognized HTTP clients. Diagnostics SHALL direct transport operations to product data-access/API-client.

#### Scenario: Native fetch in JSX

- **WHEN** a presentation component calls global fetch
- **THEN** lint reports its source location and correction

### Requirement: Browser source reaches no server runtime

Source files of `platform:frontend` projects, other than tests and `*.config.*` build tooling, SHALL NOT reach a Node built-in or a server-only package through runtime imports, directly or transitively through any workspace file, relative path, path alias, re-export or literal dynamic `import()`. Type-only edges SHALL NOT count. Browser roots derive from Nx `platform:` tags.

#### Scenario: Server-only package

- **WHEN** browser source reaches `@nestjs/*`, `express`, `pg`, `drizzle-orm/node-postgres`, `nodemailer`, `dotenv`, `stripe` or the `better-auth` root, `better-auth/plugins` or `better-auth/node` entrypoint
- **THEN** `npm run lint` fails with `browser-no-server-runtime`

#### Scenario: Transitive Node built-in

- **WHEN** a frontend feature file imports a neutral library through its alias and that library imports `node:fs`
- **THEN** `npm run lint` fails with `browser-no-server-runtime` naming the feature file, the path through the library and `fs`

#### Scenario: Browser entrypoint and type-only use

- **WHEN** a frontend file imports `better-auth/react` and `better-auth/client/plugins`, and another uses `import type { Pool } from 'pg'`
- **THEN** the graph check accepts both

#### Scenario: Permitted Node use

- **WHEN** a `platform:backend` file imports `node:crypto`, `pg` and `better-auth`, or a neutral file that no browser source reaches imports `node:crypto`
- **THEN** the graph check accepts it

#### Scenario: Installed package internals

- **WHEN** a browser file imports an installed package outside the server-only list that needs Node internally
- **THEN** the graph check does not report it, because installed package internals are not traversed

### Requirement: Source imports workspace source, not build output

Source files of every Nx project SHALL NOT import workspace build or cache output (`dist/`, `out-tsc/` or `.nx/` at the workspace root or inside a project). Projects SHALL import other projects through their `@application-foundation/*` path alias and their own files through relative source paths.

#### Scenario: Project-local compiled output

- **WHEN** a library file imports `../out-tsc/index.js` or another project's `dist/` output
- **THEN** `npm run lint` fails with `no-build-output-import`; importing the same code through its alias passes

### Requirement: Source has no runtime import cycles

Source files of every Nx project SHALL form no import cycle in which every edge is a runtime edge, including cycles through re-export barrels and across projects. A cycle closed only by a type-only edge is not a runtime cycle and SHALL be accepted.

#### Scenario: Barrel cycle

- **WHEN** a barrel re-exports a member file that imports a value back through the barrel
- **THEN** `npm run lint` fails with `no-runtime-cycles` naming the cycle

#### Scenario: Type-only back edge

- **WHEN** file A imports a value from file B and B uses `import type` from A
- **THEN** the graph check accepts the pair

### Requirement: File-graph participation derives from Nx metadata

The file-graph checks SHALL cover the source of every Nx project derived from native Nx metadata, including newly generated projects outside `apps/` and `libs/`, without a second project list, and SHALL fail rather than run without the Nx project graph.

#### Scenario: New project root

- **WHEN** a generated Nx project under a new top-level directory contains a runtime cycle
- **THEN** the graph check reports it with no configuration change

### Requirement: File-graph checks fail on unresolved runtime imports

The file-graph checks SHALL fail with `no-unresolvable-dependency` for any runtime import from participating source that cannot be resolved, so the other graph rules cannot pass on an incomplete graph. Stylesheet imports, Vite query-suffixed asset specifiers and `virtual:` modules belong to the bundler and are exempt. Non-literal dynamic imports and computed `require` calls are invisible to the graph; TypeScript typecheck owns type-only references.

#### Scenario: Unresolvable alias

- **WHEN** a source file imports an alias missing from `tsconfig.base.json`
- **THEN** `npm run lint` fails with `no-unresolvable-dependency` naming the specifier

#### Scenario: Bundler-owned specifier

- **WHEN** a source file imports `./theme.css` or `./logo.svg?url`
- **THEN** the graph check does not report it as unresolved
