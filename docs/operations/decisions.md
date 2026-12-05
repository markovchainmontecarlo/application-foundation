# Technology decisions

Accepted foundation: Nx, strict TypeScript, npm workspaces and one lockfile; React/Vite/React Router; shadcn Base UI/Tailwind; Zod; TanStack Query; NestJS REST/OpenAPI; openapi-typescript/openapi-fetch; ordinary feature mappers; PostgreSQL/Drizzle; Better Auth; Vitest/Playwright; Docker and GitHub Actions. React Hook Form is the selected form library and Stripe's official SDK the selected payment integration once a product needs them; neither is installed.

Managed containers and managed PostgreSQL are the hosting direction. Cloud Run is the initial target, not a provisioned service. Email provider, object-storage provider, Stripe merchant/business model, Google OAuth app credentials, domains, regions and infrastructure budgets remain deployment/product configuration decisions. Do not select a paid service or use credentials silently.

Generation ownership: Nx generates framework scaffolding; shadcn adds owned component source; OpenAPI types are regenerated, never hand-edited; Drizzle generates migrations for review. The scaffolding generator composes native Nx generators for the authenticated product foundation; the initial `app` application is its output. Do not create placeholder automation claiming it supports production.

Authentication configuration and browser-origin/session behavior must be exercised with local services. Google and Stripe require separately authorized live testing. Runtime validation is independent of generated TypeScript. Browser form validation is usability, never server authority.

## Identity and data ownership

Local platform identity and product grants are separate from product-owned records and memberships; no cross-domain SSO or legacy account consolidation is claimed. Production recovery objectives, alert thresholds and account ownership remain operational decisions outside code conformance; payment semantics still require scoped product requirements.
