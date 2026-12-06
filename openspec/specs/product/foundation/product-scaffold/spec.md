# product/foundation/product-scaffold Specification

## Purpose

Lets a contributor create a new independently owned product foundation inside the monorepo, with a web app, an API and product-owned libraries, without inventing business behavior or overwriting existing work.

## Requirements

### Requirement: Product generation inputs

The product generator SHALL require a lowercase kebab-case product name and two distinct integer web and API ports between 1024 and 65535, SHALL accept no other options, and SHALL refuse any other input before writing files.

#### Scenario: Invalid name or ports

- **WHEN** a contributor supplies a name that is not kebab-case, a port outside 1024–65535, a non-integer port or equal web and API ports
- **THEN** generation fails with an explanatory error and the workspace is unchanged

#### Scenario: Stack selection option supplied

- **WHEN** a contributor passes a removed option such as `--persistence` or `--identity`
- **THEN** Nx schema validation refuses the invocation and no file is written

### Requirement: Existing destinations are never overwritten

The product generator SHALL refuse generation when any product destination directory (`apps/<name>-web`, `apps/<name>-api`, `libs/<name>`) already has content or any Nx project is named `<name>` or starts with `<name>-`.

#### Scenario: Occupied destination

- **WHEN** a contributor generates a product whose destination already contains files
- **THEN** generation fails with "Product destination already exists" and no file is written

### Requirement: Configured port collisions are refused

The product generator SHALL refuse a requested web or API port that another project's Vite configuration or environment example already configures.

#### Scenario: Port already configured

- **WHEN** an existing project configures the requested web port
- **THEN** generation fails before writing and reports that the port is already configured

### Requirement: Generated projects and ownership tags

The product generator SHALL emit a thin React web app, a thin NestJS API app and product-owned feature, API, API-client and data-access libraries, each tagged with exactly one `scope:<name>` tag, a `platform:` tag and, for libraries, a `type:` layer tag.

#### Scenario: Default generation

- **WHEN** a contributor generates product `workshop`
- **THEN** the workspace gains `workshop-web`, `workshop-api`, `workshop-feature`, `workshop-feature-api`, `workshop-api-client` and `workshop-data-access`, all tagged `scope:workshop`

Generated product libraries SHALL place frontend features, UI, data-access and API-client under libs/<product>/frontend and backend responsibilities under libs/<product>/api. Native metadata and imports SHALL agree with this organization. Directories SHALL NOT require separate projects unless a useful enforceable project boundary needs one.

#### Scenario: Generated ownership

- **WHEN** a new product is generated
- **THEN** its frontend/backend owners and native checks are discoverable from generated instructions

### Requirement: Generated products start neutral and own a token theme

A generated web app SHALL start with an anonymous Hello world landing page that has no header, drawer, navigation shell or login requirement; its feature SHALL NOT wrap the landing page in the account gate. The web app SHALL own a token theme in its stylesheet on top of the shared UI styles: product-qualified primitives as the only raw colors, the core semantic roles, component tokens and a dark color scheme. It SHALL NOT import another product's sources or a shared layout or theme catalogue.

#### Scenario: New product landing page

- **WHEN** a contributor generates product `workshop` and opens its web app anonymously
- **THEN** the page shows "Hello world" in the product's theme without a shell or account form

### Requirement: Generated verification targets

A generated product SHALL provide native targets to regenerate its API transport, typecheck and build both apps after regeneration, run local SEO conformance for the web app and prune the API for packaging.

#### Scenario: Generated product verifies locally

- **WHEN** a contributor runs `api-generate`, `build`, `typecheck` and `lint` for the generated apps, then the web `seo` target and the API `prune` target
- **THEN** each target exists and completes against the generated source without live providers

### Requirement: Generation writes only inside the product without inventing behavior

The product generator SHALL write only inside the product's own directories (`apps/<name>-web`, `apps/<name>-api`, `libs/<name>`). Product import names SHALL follow the fixed workspace patterns `@application-foundation/<layer>/<name>`, so no shared file gains a per-product entry. The generated feature SHALL render the neutral Hello world page rather than simulating business behavior.

#### Scenario: Shared root files after generation

- **WHEN** generation completes
- **THEN** `tsconfig.base.json`, `package.json`, `nx.json`, the root ESLint configuration, `.gitignore`, `.vscode/launch.json` and `docs/capabilities.md` are unchanged, and the product's libraries resolve through the fixed import-name patterns

### Requirement: Generated source is product-owned

Generated source SHALL become editable product-owned source with no synchronization to later template changes, and generation SHALL reuse installed workspace dependency versions without installing packages.

#### Scenario: Template evolves later

- **WHEN** the generator templates change after a product was generated
- **THEN** the existing product's source is unaffected until its owner edits it deliberately

### Requirement: Generated local setup is executable

A generated product SHALL include the environment example its instructions reference, a product-owned Drizzle schema/configuration location, native migration generation/application commands and a native command that creates its local role and database from its configuration when they are missing and closes the database to other roles. Commands SHALL target its configured business database, preserve applied migrations, and require no live provider. Local identity setup and product grants SHALL be documented.

#### Scenario: Fresh local setup

- **WHEN** a contributor follows generated instructions using isolated local services
- **THEN** the product starts with its own business database and a granted test account can use its profile without guessing missing configuration
