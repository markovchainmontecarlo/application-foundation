# experience/account/account-session Specification

## Purpose

Defines the shared account experience that foundation products compose: sign-in, registration, recovery and session state, presented inside each product's own layout without leaking one identity's protected data to another.

## Requirements

### Requirement: Account form modes

The shared account form SHALL offer sign-in with email or username, registration with name, username, email and a password of at least eight characters, password-reset request by email, and password reset when the page URL carries a reset token.

#### Scenario: Reset link opened

- **WHEN** a visitor opens the form from a URL containing a reset `token`
- **THEN** the form shows "Set a new password" and asks only for the new password

### Requirement: Account feedback is announced accessibly

The account form SHALL show outcomes as text, using an alert role and moving focus to the message for errors and a status role otherwise, and SHALL disable submission while a request is in flight.

#### Scenario: Registration submitted

- **WHEN** registration succeeds
- **THEN** a status message tells the visitor to check their email to verify the account

#### Scenario: Identity service unreachable

- **WHEN** an account request cannot reach the service
- **THEN** the form shows "Unable to connect. Please try again." as an alert and receives focus

### Requirement: Recovery does not reveal account existence

A password-reset request SHALL report the same outcome whether or not an account exists for the supplied email.

#### Scenario: Unknown email

- **WHEN** a visitor requests a reset for an email with no account
- **THEN** the form shows "If the account exists, a reset link has been sent."

### Requirement: Google sign-in appears only when enabled

The account form SHALL offer Google sign-in only when the product web build enables it, and SHALL return the visitor to the configured return URL afterwards.

#### Scenario: Google not enabled

- **WHEN** a product is built without the Google flag
- **THEN** no Google sign-in control is rendered

### Requirement: Account gate leaves the frame to the product

The shared account library SHALL offer a gate that shows a loading status while the session first resolves, the account form to anonymous visitors and the product's own content, with the session and a sign-out operation, to signed-in people, without adding page chrome.

#### Scenario: Anonymous visit to a gated screen

- **WHEN** an anonymous visitor opens a screen a product wraps in the account gate
- **THEN** the gate shows "Welcome back" and the sign-in form instead of the product content

### Requirement: Protected data is discarded when the identity changes

When the signed-in account changes or signs out, including changes observed from another tab, expiry or revocation, the shared session state SHALL cancel and clear every cached product query before reporting the new state, so late responses for the previous identity cannot render.

#### Scenario: Sign-out

- **WHEN** a signed-in user signs out
- **THEN** cached product data is cleared and protected requests from the browser are refused with 401
