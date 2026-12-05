# App API library routing

Read [root](../../../AGENTS.md) and the [product owner](../../../apps/app-web/AGENTS.md).

`src/transport` adapts HTTP (controllers, DTOs, session/origin checks) and delegates to application code; `src/infrastructure` owns the database, Drizzle schema and provider calls; `src/composition` binds them in the Nest module. Add `src/application` for use cases and the ports they need, and `src/domain` for framework-free business rules, when the product defines them. `npm run lint` checks these layers. Run `npx nx run app-api:api-generate` after DTO changes; never hand-edit derived schemas.
