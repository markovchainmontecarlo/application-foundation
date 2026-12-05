# experience/discovery/search-visibility Specification

## Purpose

Defines how each product declares which routes seek search discovery, keeps previews and private routes out of indexes, serves public pages as meaningful initial HTML and checks that intent locally.

## Requirements

### Requirement: Route audiences are declared by the product

Each participating web app SHALL declare a default audience, one of `public-search`, `preview`, `authenticated-app` or `public-unlisted`. Per-route audience overrides SHALL name exact normalized paths, and indexable routes SHALL require a configured public origin.

#### Scenario: Public-search route without an origin

- **WHEN** a configuration declares a `public-search` route but no public origin
- **THEN** the configuration is rejected before inspection

### Requirement: Non-public routes are excluded from indexes

Routes whose audience is not `public-search` SHALL carry a `noindex` directive in their initial HTML or response headers. Generated product and preview apps SHALL default to a non-indexing audience.

#### Scenario: Generated product web app

- **WHEN** a default product's web app is served
- **THEN** its initial HTML carries a `noindex` robots directive

### Requirement: Missing public routes return not found

A product with public-search routes SHALL answer unknown paths with 404 or 410.

#### Scenario: Unknown path

- **WHEN** the checker requests a path that does not exist
- **THEN** the served response status is 404 or 410

### Requirement: SEO conformance is checked locally

The SEO checker SHALL fetch only loopback origins, inspect locally built production output, compare canonical and sitemap values against the declared public origin, never follow redirects to external hosts or execute page scripts, and write JSON and Markdown reports with the response evidence they used.

#### Scenario: Failed or unverifiable check

- **WHEN** any applicable check fails or cannot be verified
- **THEN** the checker writes a failing report and exits 1

### Requirement: Public-search pages serve meaningful initial HTML

A `public-search` page SHALL deliver its primary content, title, description, canonical URL and declared structured data in the initial HTML without client JavaScript, SHALL be allowed by robots and SHALL be listed in the sitemap.

#### Scenario: Public page fixture without JavaScript

- **WHEN** the SEO checker inspects a served `public-search` page fixture without executing scripts
- **THEN** it passes only when the initial HTML contains the content, title, description, canonical URL on the public origin and declared structured data
