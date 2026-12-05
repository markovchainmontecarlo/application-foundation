# visual/theming/semantic-tokens Specification

## Purpose

Defines the shared semantic token vocabulary and accessible primitives that let every product supply its own visual identity without forking shared components or sharing brand values.

## Requirements

### Requirement: Products supply the core semantic values

A product theme — the product's own stylesheet, or a skin stylesheet the product scopes to an attribute — SHALL define the core semantic custom properties consumed by shared UI: `--background`, `--foreground`, `--card`, `--primary`, `--primary-foreground`, `--secondary`, `--muted-foreground`, `--border`, `--destructive` and `--radius`.

#### Scenario: Product theme applied

- **WHEN** a product stylesheet defines the core values and imports the shared UI styles
- **THEN** shared controls render with that product's colors and radius

### Requirement: Optional tokens fall back to core values

Shared UI SHALL derive optional semantic values from the core vocabulary when a product omits them: card and secondary foregrounds from `--foreground`, muted and accent from `--secondary`, input from `--border`, ring from `--primary`, control radius from `--radius`, and heading font from the body font.

#### Scenario: Theme without a ring color

- **WHEN** a product omits `--ring`
- **THEN** focus rings use the product's `--primary` value

### Requirement: Shared primitives expose behavior, not brand

Shared UI SHALL provide accessible button and input primitives styled only through semantic and component tokens, with button variants `default`, `outline`, `secondary`, `ghost`, `destructive` and `link`, visible focus rings, disabled and invalid states. Shared controls SHALL contain no product names, brand values or product-specific branches.

#### Scenario: Invalid input

- **WHEN** an input is marked `aria-invalid`
- **THEN** it renders the destructive border and ring derived from the product's `--destructive` value

### Requirement: Products own themes, layout and composition

Each product SHALL own its theme values, typography, assets, page layout and responsive composition in its own app stylesheet and feature markup. A product SHALL NOT import another product's theme or feature styles, and shared UI SHALL NOT provide a page layout language or global theme registry.

#### Scenario: Independent visual identities

- **WHEN** two products with different theme stylesheets are built
- **THEN** each renders its own theme values and layout while using the same shared primitives

### Requirement: Alternative themes are attribute-scoped token sets

A product that offers more than one theme SHALL define each alternative as a token set scoped to an attribute or color-scheme condition (for example `[data-theme="<id>"]` or `prefers-color-scheme: dark`) that reassigns semantic roles and component tokens to its primitives; switching themes SHALL change only that attribute or condition.

#### Scenario: Theme attribute change

- **WHEN** a product sets `data-theme` on a container to an alternative theme it defines
- **THEN** shared controls inside that container render the alternative theme's primary value without any change to control source

### Requirement: Reusable visual decisions are tokens

A product SHALL express a visual value it reuses as a token, not as repeated literals in components or page styles. Raw palette, font and sizing values SHALL be primitive tokens that semantic roles reference, and existing Tailwind scales SHALL be used where they satisfy the need.

#### Scenario: Brand color used in several places

- **WHEN** a product's brand color appears in its semantic roles, gradients and decorative elements
- **THEN** it is defined once as a primitive token and every use references that token or a role mapped to it

Maintained checks SHALL reject authored literal colors outside primitive-token declarations in CSS, JSX styles and Tailwind utilities, including built-in palette bypasses. Hex, named, RGB/HSL and modern functional forms SHALL be covered. Semantic keywords SHALL remain allowed; image assets and actual user-data colors SHALL have documented narrow treatment.

#### Scenario: Color in a component

- **WHEN** a component uses #234223 or a hardcoded palette utility
- **THEN** lint identifies the location and directs use of a semantic role backed by a primitive

### Requirement: Component tokens express intentional control differences

Control radius, height and inline padding SHALL be component tokens that products set where semantic roles are insufficient. Products SHALL NOT add a token for every property or a redundant alias of an existing role.

#### Scenario: Same button, different shapes

- **WHEN** the shared button renders in a product that sets `--control-radius: 9999px` and in one that sets `--control-radius: 0`
- **THEN** it has a fully rounded radius in the first and a square radius in the second without any product branch in the button

### Requirement: Theme changes propagate to shared controls

A change to a semantic role or component token at a scope SHALL reach every shared control within that scope without editing control source. Product styles SHALL adjust shared controls by setting token values at a scope, not by hardcoding the properties those tokens own.

#### Scenario: Action color change

- **WHEN** a product's action role (`--primary`) changes at its root
- **THEN** its default-variant shared buttons outside overriding sections render the new color

#### Scenario: Section control size change

- **WHEN** a section sets a different `--control-height`
- **THEN** shared buttons inside that section take that height

### Requirement: Section overrides inherit through scoped tokens

A section that needs a different treatment SHALL set token values on its own element so descendant shared controls inherit them, and the override SHALL NOT affect other sections.

#### Scenario: Hero section

- **WHEN** a product's hero section sets its action role to a light primitive
- **THEN** buttons in the hero render the light action color while another section's button keeps the product's root action color

### Requirement: One theming contract with distinct product identities

Products SHALL share one semantic and component token contract while varying typography, color, density, control shape and composition. The foundation SHALL NOT provide a runtime theme registry, a second styling framework or a second component system.

#### Scenario: Distinct examples

- **WHEN** several products are built
- **THEN** each renders its own theme values and layout through the same shared primitives and token names

### Requirement: Theme declarations are not blanket exemptions

Only primitive declarations SHALL admit raw palette colors: `--<scope>-*` in a product theme stylesheet and `--<id>-*` in a skin stylesheet `src/styles/skins/<id>.css`. Placing component selectors in a theme or skin file SHALL NOT bypass the rule. Semantic and component roles SHALL reference primitives or existing roles.

#### Scenario: Hardcoded selector in theme

- **WHEN** a selector in the theme stylesheet sets a raw background color
- **THEN** lint rejects it while permitting the equivalent primitive declaration and semantic reference
