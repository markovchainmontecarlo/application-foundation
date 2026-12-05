# architecture/foundation/data-ownership Specification

## Purpose

Defines data ownership for every foundation product: one platform identity database plus a separate PostgreSQL business database owned by each product, changed only through reviewed Drizzle migrations that are applied explicitly.

## Requirements

### Requirement: Separate identity and product databases

The platform identity database SHALL hold accounts, sessions, verification state and product grants. Each participating product SHALL own a separate PostgreSQL business database for its records, memberships and permissions.

#### Scenario: Local composition

- **WHEN** local services start
- **THEN** the identity store and each application's store are separate PostgreSQL databases with separate credentials

### Requirement: Products never read the identity database

A product service SHALL receive only its own database URL, the identity service URL, its product identifier and its web origin, and SHALL obtain account information only through the identity service's HTTP interface.

#### Scenario: Product configuration

- **WHEN** a product API starts
- **THEN** its required configuration includes no identity database URL or identity secret, and startup fails if a required value is missing or malformed

### Requirement: Product records reference platform account identifiers

Product records that belong to a person SHALL store the platform account identifier as an opaque owner reference and SHALL scope reads and writes to the verified caller's identifier.

#### Scenario: Two users' owned records

- **WHEN** two granted users each create records a product stores against their account identifier
- **THEN** each user's reads return only their own records

### Requirement: Schema changes use reviewed migrations

Product schema changes SHALL be expressed in the product's Drizzle schema, generated into SQL migrations that are reviewed and committed, and applied history SHALL NOT be rewritten.

#### Scenario: Schema change

- **WHEN** a contributor changes a product schema
- **THEN** they generate a new SQL migration, review it and commit it alongside the schema change, leaving earlier migration files unchanged

### Requirement: Migrations run only on explicit command

Identity and product migrations SHALL be applied by explicit operator commands against the configured database; services SHALL NOT migrate on startup, and repeated runs SHALL leave an up-to-date database unchanged.

#### Scenario: Re-running migrations

- **WHEN** an operator runs a product's migrate command twice
- **THEN** the second run applies nothing

### Requirement: Generated products supply the connection only

The product generator SHALL provide a bounded product database connection and the identity consumer, plus an empty product-owned schema module, Drizzle configuration and explicit migration commands. It SHALL NOT invent business tables or migration SQL; the product owner defines those. Applying migrations before any have been generated SHALL report no migrations yet without claiming business schema exists.

#### Scenario: Freshly generated product

- **WHEN** a product is generated
- **THEN** it has a product database connection provider an empty schema module and migration tooling but no business tables or generated migration SQL
