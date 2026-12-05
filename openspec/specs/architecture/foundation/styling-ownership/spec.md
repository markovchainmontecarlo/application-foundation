# architecture/foundation/styling-ownership Specification

## Purpose

Defines who owns styling in a product: Tailwind utilities for ordinary layout, product feature code for composition, shared UI for reusable controls, and a small product stylesheet for tokens and what utilities cannot express clearly.

## Requirements

### Requirement: Utilities own ordinary layout

Product markup SHALL express ordinary layout and responsive composition (grid, flex, spacing, alignment, sizing and breakpoints) with Tailwind utilities instead of bespoke layout classes.

#### Scenario: Responsive footer

- **WHEN** a product's footer columns collapse from four to two columns on narrow screens
- **THEN** the change is expressed by responsive utilities in the feature markup

### Requirement: Custom CSS is limited to what utilities cannot express clearly

Product stylesheets SHALL contain token definitions, font loading, and effects or selectors that utilities cannot express clearly, such as layered background images, pseudo-elements and reduced-motion rules. Custom CSS SHALL remain wherever it is the simpler complete expression.

#### Scenario: Hero background

- **WHEN** a hero needs a gradient over a background image
- **THEN** that effect may live in the product stylesheet while the hero's layout uses utilities

### Requirement: Feature code owns composition and shared UI owns controls

Product feature code SHALL own page composition, content and intentional layout differences. Shared UI SHALL own reusable controls and their styling contract, and SHALL NOT provide a universal page layout or product configuration language.

#### Scenario: Adding a page section

- **WHEN** a product adds a section
- **THEN** the section's markup and layout live in that product's feature library and reuse shared controls

### Requirement: Stylesheets source the libraries they render

A product stylesheet SHALL generate utilities for the product's own feature library and, when the product composes the shared account gate or forms, for the shared account library. A product stylesheet SHALL NOT source another product's libraries.

#### Scenario: Signed-out visitor at a gated screen

- **WHEN** a product renders a screen inside the shared account gate for a signed-out visitor
- **THEN** the account form has its centered max-width layout

### Requirement: Styling checks cover native source formats

The normal lint command SHALL check CSS ownership and JSX styling bypasses using the appropriate maintained parser/check owner. Necessary local effects, scoped token overrides and Tailwind layout SHALL remain supported. No rule SHALL require all CSS to live in one file or prohibit every numeric layout value.

#### Scenario: Local effect

- **WHEN** a product stylesheet defines an effect using semantic colors and a feature uses Tailwind layout
- **THEN** checks permit both while rejecting literal theme bypasses
