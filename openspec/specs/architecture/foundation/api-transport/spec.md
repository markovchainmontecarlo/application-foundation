# architecture/foundation/api-transport Specification

## Purpose

Defines the shared conventions by which a product's NestJS API publishes its HTTP contract and its React frontend consumes it through generated, typed transport and UI-owned models.

## Requirements

### Requirement: API surface under one prefix

A foundation product API SHALL serve its routes under the `/api` prefix, SHALL expose `GET /api/health` returning `{"status":"ok"}` while the process serves requests, and SHALL publish interactive OpenAPI documentation at `/api/docs`.

#### Scenario: Health check

- **WHEN** a client requests `GET /api/health` from a running product API
- **THEN** the response is 200 with body `{"status":"ok"}`

### Requirement: Request bodies are validated at runtime

A foundation product API SHALL validate request bodies against their declared DTOs at runtime, transforming accepted values and rejecting payloads with undeclared properties or invalid values with 400, independent of TypeScript types.

#### Scenario: Undeclared property

- **WHEN** a client posts a body containing a property the DTO does not declare
- **THEN** the API responds 400 and performs no write

### Requirement: Backend DTOs own the OpenAPI contract

The OpenAPI document and the generated TypeScript schema for each product client SHALL be derived from backend DTO and Swagger metadata by the product's generation command, and SHALL NOT be edited by hand.

#### Scenario: Contract change

- **WHEN** a contributor changes a controller DTO and runs the product's API generation command
- **THEN** the committed `generated/openapi.json` and `schema.d.ts` are regenerated from that DTO

#### Scenario: Stale committed contract

- **WHEN** committed generated artifacts differ from what generation produces
- **THEN** regeneration produces a diff that review or CI detects

### Requirement: Builds regenerate transport first

A generated product's web build and both apps' typecheck SHALL depend on the API's transport generation target so that frontend compilation uses the current contract.

#### Scenario: Typecheck after DTO change

- **WHEN** a contributor typechecks the generated web app after changing a DTO
- **THEN** transport generation runs before the typecheck

### Requirement: Frontend transport stays in data access

Frontend presentation SHALL consume UI-owned models and hooks from the product's data-access library. Generated clients and transport types SHALL be used only by API-client and data-access layers, and backend DTO or ORM types SHALL NOT reach presentation.

#### Scenario: Data-access mapping

- **WHEN** a feature screen needs server data
- **THEN** it calls a data-access hook that maps the generated response into a UI-owned model and reports a user-facing error without transport internals

Data-access public view models SHALL be explicitly UI-owned; generated type aliases, re-exports and generated-type annotations SHALL NOT define their public view-model fields. Exported data-access hooks SHALL declare explicit return contracts built from UI-owned models, so inferred DTO results cannot silently become their public boundary. Hooks SHALL adapt transport responses to those models. Checks SHALL reject those explicit leakage forms; semantic correctness remains covered by mapper tests and review.

#### Scenario: Generated alias exported

- **WHEN** data-access exports a generated response type as its view model
- **THEN** lint rejects it and directs the author to an explicit UI-owned contract

### Requirement: Credentialed same-origin requests

Generated product clients SHALL send requests with browser credentials included, and each API SHALL allow CORS only from its configured web origin.

#### Scenario: Request from another origin

- **WHEN** a browser page on an unconfigured origin calls a product API
- **THEN** the API does not grant that origin cross-origin access

### Requirement: Transport renames remain behind mapping

A transport-only DTO field rename SHALL require regeneration and adaptation changes without requiring changes to the consuming presentation source. Genuine product-semantic changes are outside this isolation guarantee.

#### Scenario: Transport-only rename

- **WHEN** a generated product's data-access rename-isolation regression renames the profile DTO field in the generated schema
- **THEN** typechecking the feature and data-access sources reports errors only in the data-access mapper until its mapping is corrected; with the correction those sources compile and the mapper returns the same UI-owned model

### Requirement: Generated contracts reflect application composition

Product contract generation SHALL discover endpoints from the same application composition that registers the running API. Adding a controller or its dependencies to that composition SHALL NOT require a second controller or provider registration list for contract generation.

#### Scenario: Controller added to composition

- **WHEN** a controller is registered in a product's application composition and its contract generation command runs
- **THEN** the generated OpenAPI document and client types include its documented endpoints without separate registration
