# shared-identity contributor routing

Read [root guidance](../../../AGENTS.md).

Verification: run `npm run verify` from the repository root, then `npm run test:e2e` with local services; [the identity suite](../../../tests/identity.spec.ts) covers grants, revocation, origin checks and session isolation.

## Local platform usage

Run `npm run services:up`, `npm run identity:migrate`, then `npm run dev:identity` (port 4441). Platform configuration is in `apps/identity-api/.env.example`; production must supply its own secret, trusted origins and database. The local example sets Better Auth's `BETTER_AUTH_TRUSTED_ORIGINS` to trust every web origin on `127.0.0.1`, so a new local product needs no identity change or restart. A product configured without `IDENTITY_URL` and `PRODUCT_ID` gets `unauthenticated` from the consumer without a request and 404 from the relay; supplying only one of them fails at startup. Applications made with `npm run app:create` start without both. Products use `readProductEnvironment`, `createIdentityConsumer`, and `identityHandler` from `@application-foundation/shared-identity/consumer`; they never receive the platform database URL. The consumer's `api.getAccess` returns `granted` (with the verified identity), `unauthenticated` (upstream 401) or `denied` (upstream 403, no product grant) and throws when identity is unavailable; `api.getSession` derives from it and returns the identity or `null`.

Register/verify through a product's `AccountGate` or the identity API. Grant or revoke access explicitly with `npm run identity:access -- grant user@example.test app` or `npm run identity:access -- revoke user@example.test app`. This is an operator command, not an end-user purchase flow. Signup alone does not grant a product. Billing is not implemented.

Local products use the same hostname, so provider cookies are shared across ports. Distinct production domains require a deliberately configured native provider sign-in flow; this local evidence does not establish cross-domain SSO.
