# product/foundation/ui-preview-scaffold Specification

## Purpose

Lets a contributor start an independently themed product as a backend-free preview with marketing, login and dashboard screens, kept out of search indexes and clearly separate from implemented capability.

## Requirements

### Requirement: Preview generation inputs and refusals

The UI preview generator SHALL require a kebab-case name and an integer port between 1024 and 65535, and SHALL refuse an existing `apps/<name>` or `libs/<name>` destination, an existing project with that name or prefix, a missing capability index, or a port another app's Vite configuration already uses, all before writing.

#### Scenario: Existing destination

- **WHEN** `apps/<name>` already contains files
- **THEN** generation fails with "Product destination already exists; edit its owned source instead" and no file is written

### Requirement: Preview screens and routing

A generated preview SHALL route `/`, `/login` and `/dashboard` to editable product feature screens and SHALL render a not-found screen for other paths.

#### Scenario: Preview routes render

- **WHEN** the generated preview is built and served
- **THEN** each of `/`, `/login` and `/dashboard` renders a visible top-level heading without page errors

### Requirement: Preview login does not simulate authentication

A generated preview SHALL NOT provide a credential form or a simulated successful sign-in; real accounts require composing the shared identity and account capabilities.

#### Scenario: Visiting the preview login screen

- **WHEN** a visitor opens `/login` on a generated preview
- **THEN** no sign-in is performed and no credentials are collected

### Requirement: Previews are not indexable

Every generated preview route SHALL carry a `noindex` robots directive and SHALL be declared with the preview audience for local SEO conformance.

#### Scenario: Robots directive on every route

- **WHEN** the generated browser check visits each preview route
- **THEN** the page has a `robots` meta directive containing `noindex`

### Requirement: Preview responsive check

A generated preview SHALL include a browser check that visits every preview route at 390px and 1440px widths, fails on horizontal document overflow or page errors, and saves screenshots for human inspection.

#### Scenario: Overflow at narrow width

- **WHEN** a preview route overflows horizontally at 390px
- **THEN** the generated `test-ui` check fails
