# product/identity/product-access Specification

## Purpose

Defines how people obtain one platform account and how each foundation product decides whether that account may use it through the shared Better Auth identity service.

## Requirements

### Requirement: One platform account per person

The platform identity service SHALL own accounts for all participating products, supporting email/password registration with a username, sign-in, sign-out, password reset and, only when both Google credentials are configured, Google sign-in.

#### Scenario: Partial Google configuration

- **WHEN** the identity service starts with only one of the Google client ID and secret
- **THEN** startup fails rather than offering an incomplete provider

### Requirement: Email verification precedes product use

The platform SHALL send a verification email on registration and SHALL NOT treat an account as a verified product identity until its email is verified.

#### Scenario: Unverified account calls a product

- **WHEN** an account with an unverified email calls a protected product endpoint
- **THEN** the product treats the caller as unauthenticated

### Requirement: Product access requires an explicit grant

Registration alone SHALL NOT grant access to any product. Access to a product SHALL exist only while the platform holds an explicit grant for that account and product identifier, managed by the local operator command `identity:access grant|revoke <email> <product>`.

#### Scenario: Newly registered account

- **WHEN** a verified account without a grant calls a product's protected endpoint
- **THEN** the product refuses the request and returns no product records

#### Scenario: Revoked grant

- **WHEN** an operator revokes an account's grant for a product
- **THEN** that account's next protected request to the product is refused

#### Scenario: Grant for a different product

- **WHEN** a verified account whose only grant names a different product identifier calls a product's protected endpoint
- **THEN** the product refuses the request as it does for an account with no grant

### Requirement: Access outcomes are distinguishable

The identity access check SHALL report a granted verified identity, an unauthenticated caller or a denied caller (verified but without a grant) as distinct outcomes, and SHALL fail closed by raising an error when the identity service is unavailable or returns a malformed identity. A product with identity not configured SHALL report every caller as unauthenticated without contacting any service.

#### Scenario: Identity service unavailable

- **WHEN** a product checks access while the identity service is down
- **THEN** the check raises an error and the product does not serve protected data

#### Scenario: Identity not configured

- **WHEN** a product configured without `IDENTITY_URL` and `PRODUCT_ID` checks access
- **THEN** the caller is unauthenticated, no identity request is made and protected endpoints refuse the caller

### Requirement: Session-only product endpoints collapse denial into 401

A product endpoint that only asks for the current verified session SHALL respond 401 both for missing sessions and for verified accounts without a grant. A product that must distinguish them SHALL use the access outcome and respond 401 for unauthenticated and 403 for denied callers.

#### Scenario: Profile without a grant

- **WHEN** a verified account whose `app` grant was revoked requests `GET /api/profile`
- **THEN** the application API responds 401

### Requirement: Products relay the native authentication protocol

Each foundation product API configured for identity SHALL relay `/api/auth/*` to the identity service on the same origin, preserving the provider's protocol and cookies, SHALL refuse non-GET/HEAD relay requests whose Origin differs from the product web origin, and SHALL store no account or session state itself.

#### Scenario: Cross-origin sign-out attempt

- **WHEN** a POST to `/api/auth/sign-out` carries an untrusted Origin header
- **THEN** the product API responds 403 without contacting the identity service

A product API with identity not configured SHALL answer `/api/auth/*` with 404 and a message that accounts are not configured.

#### Scenario: Account route without identity

- **WHEN** a product configured without identity receives a request under `/api/auth/`
- **THEN** it responds 404 without contacting any service

### Requirement: Record authorization stays with the product

After platform access succeeds, each product SHALL enforce its own record and membership authorization against its own database. Membership, roles and record ownership SHALL NOT be stored in the platform identity database.

#### Scenario: Record outside the caller's membership

- **WHEN** a granted account requests a record that the product's own data does not authorize for that account
- **THEN** the product API refuses the request without consulting identity for membership
