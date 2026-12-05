# architecture/foundation/verification Specification

## Purpose

Defines the repository's maintained checks for the common foundation, what each one establishes and what it does not, so contributors choose verification proportional to the guarantees a change affects.

## Requirements

### Requirement: Baseline source verification

`npm run verify` SHALL regenerate participating product API artifacts, lint every project and owned stylesheet, run the file-graph checks, typecheck participating applications and repository tools, run the configured Vitest suites and build participating applications discovered through native Nx targets. It SHALL NOT run generator smoke, SEO, browser or database suites, audits or container packaging.

#### Scenario: Baseline passes

- **WHEN** `npm run verify` exits 0
- **THEN** lint, file-graph checks, typecheck, unit tests and builds passed for the configured projects, and no browser, database, SEO or generator-output guarantee is implied

Normal verification SHALL discover applicable generated product build/typecheck/lint targets and file-graph participation through native Nx metadata rather than a second product registry. Generated API freshness SHALL be checked for participating products. Browser/database checks remain separately explicit.

#### Scenario: New product coverage

- **WHEN** a newly generated product contains a type error
- **THEN** normal verification fails for that product without manually adding its name to root scripts

### Requirement: Generator output is verified by building generated products

Generator changes SHALL be verified by generating into a disposable copy of the repository and running the generated product's native build, typecheck, lint and SEO checks. Template inspection alone SHALL NOT count as verification, and smoke runs SHALL NOT modify the working checkout or call live providers.

#### Scenario: Default product smoke

- **WHEN** `npx nx run scaffolding:smoke` passes
- **THEN** a product was generated in a disposable copy and its build, typecheck, lint, SEO, API prune and generated routing links passed, and root lint rejected seeded generated-product violations including a browser file reaching `node:fs` and a runtime cycle, then passed once they were removed

#### Scenario: UI preview smoke

- **WHEN** `npx nx run scaffolding:smoke-ui` passes
- **THEN** a generated preview built, typechecked, linted, passed SEO and passed its browser route check

### Requirement: Browser and database journeys are separate local checks

The application browser suite (`tests/app.spec.ts`), the identity suite (`tests/identity.spec.ts`) and the scaffolding connected journey SHALL run as separate local checks against locally built services and local databases. The application suite establishes the anonymous landing page and the anonymous profile refusal; the identity suite establishes grants specific to the product, revocation, origin refusal, sign-out and per-account isolation through the application API; the journey drives the shared account gate in a browser and establishes that a root action-color token reaches the account form's submit button and that a scoped control-height token reaches that button and the password input. Suites SHALL start their own servers and refuse reuse of an existing server.

#### Scenario: Missing local prerequisites

- **WHEN** Docker services, migrations or Playwright browsers are unavailable
- **THEN** the affected journey is reported as a verification gap, not as passed or waived

### Requirement: CI runs the configured gates

The repository CI workflow SHALL run baseline verification, the default product smoke, SEO conformance, a generated-client freshness diff, production dependency audits, API packaging, the application and identity browser suites and the connected scaffolding journey against local services, and container image builds.

#### Scenario: Stale generated client in CI

- **WHEN** committed participating product generated clients differ from regenerated output
- **THEN** the CI freshness diff step fails

### Requirement: Enforcement proves rejected and permitted cases

Every added boundary rule SHALL have positive and negative fixtures exercising actual lint execution and actionable file/line diagnostics; file-graph rules SHALL run seeded rejected and permitted cases through the installed Dependency Cruiser with the repository configuration derivation, asserting the intended rule name rather than accepting unrelated resolution failures. Supported portable and Nx installed package consumers SHALL be verified.

#### Scenario: Legitimate composition

- **WHEN** fixtures contain route layouts, Nest wiring, semantic tokens and framework-neutral ports
- **THEN** checks accept them while the paired violations fail

#### Scenario: Graph fixtures

- **WHEN** `npm run test:architecture` runs the graph fixtures
- **THEN** each seeded alias, relative, re-export, dynamic-import, build-output, cycle and unresolved violation fails with its rule and each permitted backend, browser-entrypoint, type-only and source-alias counterpart passes

### Requirement: Generated-product qualification includes a connected local journey

Disposable generated-product qualification SHALL exercise documented configuration, migrations, generated transport, lint, types, build and a representative local authenticated database/browser journey. It SHALL isolate services and state from running experiments, clean owned resources and record exact scope.

#### Scenario: Generated product qualification

- **WHEN** `npx nx run scaffolding:smoke-journey` passes
- **THEN** the generated app accessed its configured local database and shared identity through the documented path; template inspection alone cannot supply this result
