# architecture/foundation/product-stack Specification

## Purpose

Defines the single supported technology stack a generated product receives (React/Vite, NestJS, PostgreSQL with Drizzle conventions, and, for products with accounts, Better Auth through the shared identity service) and how those parts are composed.

## Requirements

### Requirement: One supported stack

Every generated product SHALL use a React/Vite web app, a NestJS API and a product-owned PostgreSQL database, and SHALL use the shared Better Auth identity service for accounts. A product without accounts MAY run with identity not configured. The generator SHALL NOT offer alternative persistence or identity stacks.

#### Scenario: Generating any product

- **WHEN** a contributor generates a product with a name and ports
- **THEN** the output is the React/Vite + NestJS + PostgreSQL + Better Auth composition with no stack choice

### Requirement: Generated API composition

A generated API SHALL validate its product configuration at startup, accepting `IDENTITY_URL` and `PRODUCT_ID` together or not at all, relay `/api/auth/*` to the identity service before JSON body parsing, allow credentialed CORS only from its web origin, serve routes under `/api` with runtime DTO validation and cookie-authenticated OpenAPI docs, and close its database pool on shutdown.

#### Scenario: Missing configuration

- **WHEN** a generated API starts without a valid `DATABASE_URL`, `WEB_ORIGIN` or `PORT`, with an invalid `IDENTITY_URL` or `PRODUCT_ID`, or with only one of `IDENTITY_URL` and `PRODUCT_ID`
- **THEN** startup fails instead of serving requests

### Requirement: Generated profile endpoint

A generated API SHALL expose `GET /api/profile`, returning the verified account's display name for a granted verified session and responding 401 otherwise, plus `GET /api/health`.

#### Scenario: Anonymous profile request

- **WHEN** a request without a verified, granted session calls `GET /api/profile`
- **THEN** the API responds 401

### Requirement: Generated web composition

A generated web app SHALL render the product feature inside a query client, and the feature SHALL start as an anonymous landing page that renders "Hello world" without a header, drawer, navigation shell or account form. The generated data-access library SHALL expose the profile as a UI-owned model through its hook, and signed-in screens a product adds SHALL be wrapped in the shared account gate. The landing page SHALL NOT expose protected data.

#### Scenario: Anonymous visitor

- **WHEN** an anonymous visitor opens a generated product
- **THEN** the page shows a "Hello world" heading with no banner or navigation landmark and no account form, and `GET /api/profile` still responds 401

#### Scenario: Gated screen

- **WHEN** a product mounts a screen inside the shared account gate and a granted, verified user opens it
- **THEN** the screen reads the profile through the data-access hook, and signing out discards it and shows the account form

### Requirement: Generated API runtime dependencies

A generated API package SHALL declare the NestJS, Swagger, validation, configuration, persistence, identity and other runtime dependencies its generated source actually uses, copying each version from the workspace manifest.

#### Scenario: Dependency declaration

- **WHEN** a product is generated
- **THEN** its API `package.json` lists `pg` and `better-auth` at the workspace's versions and no other database or identity client

Generated product persistence and migration commands SHALL declare the actual runtime/tool dependencies they use at workspace versions. Product application wiring SHALL bind layered owners.

#### Scenario: Packaged generated API

- **WHEN** the generated API is pruned and built
- **THEN** its persistence dependencies resolve without relying on undeclared parent workspace modules

### Requirement: Generated stylesheet sources

A generated web stylesheet SHALL generate utilities from the shared UI styles, the product's own feature library and the shared account library, and SHALL NOT reference another product's sources.

#### Scenario: Building a generated product

- **WHEN** a generated product's web app is built
- **THEN** its CSS contains the utilities of its feature and the shared account controls, and the stylesheet names no other product's library
