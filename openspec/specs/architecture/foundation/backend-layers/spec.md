# architecture/foundation/backend-layers Specification

## Purpose

Defines backend ownership and dependency direction that isolate useful business behavior from HTTP and persistence without requiring ceremonial abstractions.

## Requirements

### Requirement: Backend responsibilities have directed dependencies

Product HTTP transport SHALL adapt requests/responses and delegate use cases to application code. Application code SHALL depend on domain behavior and owned ports rather than HTTP objects or concrete infrastructure. Infrastructure SHALL implement persistence/provider operations and may depend inward; domain code SHALL remain framework-free. Composition SHALL bind implementations. Empty domain libraries and one interface per class SHALL NOT be required.

#### Scenario: Controller queries persistence

- **WHEN** a controller imports a database driver or ORM
- **THEN** lint rejects the dependency and directs it to the product infrastructure owner

### Requirement: Local backend edges are checked

Backend layering checks SHALL cover relative imports as well as Nx project edges, including application-to-infrastructure and domain-to-outer-layer imports. Framework-neutral function ports are permitted.

#### Scenario: Relative import bypass

- **WHEN** application code imports a concrete infrastructure module through a relative path
- **THEN** lint rejects that edge; composition wiring the same implementation remains permitted

### Requirement: Generated product APIs demonstrate the layers

Generated product APIs SHALL demonstrate these boundaries — transport, infrastructure and composition directories, with application ports added when behavior needs them — while preserving their HTTP contracts and identity/grant checks.

#### Scenario: Generated product layers

- **WHEN** `scaffolding:smoke` generates a product and seeds transport persistence and a runtime cycle
- **THEN** root lint rejects each seeded violation and accepts the clean generated layers

### Requirement: Public entrypoints do not bypass internal direction

Internal backend layers SHALL NOT import their own outward-facing public entrypoint to reach otherwise prohibited layers. Composition and external consumers SHALL remain able to use their permitted dependencies.

#### Scenario: Application imports its public barrel

- **WHEN** application code imports its own public entrypoint that exposes composition or outer implementations
- **THEN** lint rejects the import and directs it to an allowed inward owner

### Requirement: Transport delegates provider operations

Transport SHALL delegate mail and payment provider operations through application-owned behavior implemented by infrastructure. Checks SHALL reject direct recognized mail/payment provider imports while permitting HTTP authentication adaptation needed to translate requests.

#### Scenario: Mail provider in transport

- **WHEN** transport imports the recognized mail provider SDK directly
- **THEN** lint rejects it and identifies infrastructure as the implementation owner

#### Scenario: Authentication headers adapted

- **WHEN** transport converts incoming HTTP headers for its admitted authentication consumer
- **THEN** lint permits that HTTP adaptation
