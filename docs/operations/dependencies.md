# Dependency compatibility

Latest stable compatible versions were selected from npm on 2026-09-05. The lockfile is the exact installation record. No --force or --legacy-peer-deps resolution is used. Recheck npm outdated and npm ls after updates.

| Family retained below latest major | Reason                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| NestJS 11.2.3 / Swagger 11.4.7     | @nx/nest 23.2.0 accepts Nest >=10 <12; latest Nest 12 is outside that contract             |
| TypeScript 5.9.3                   | openapi-typescript 7.13 requires TypeScript ^5; latest compiler 7 is outside that contract |
| Vitest/coverage/UI 4.1.11          | @nx/vitest 23.2 supports Vitest 3 or 4, not 5                                              |
| ESLint/@eslint/js 9.39.5           | Current React/import lint plugins exclude ESLint 10                                        |
| @types/node 22.20.1                | Matches the supported Node 22 runtime rather than declaring APIs from Node 26              |

Node 22.22.3 is the verified local runtime; npm 12.0.2 resolves the tree correctly. Initial npm 10 installation failed internally; do not work around it with unsupported peers. React Router and other direct dependencies were updated beyond generator defaults where compatible.

Audit currently reports four moderate entries in the Drizzle Kit -> deprecated esbuild-kit -> esbuild development-tool chain. The suggested force fix downgrades Drizzle Kit to 0.18.1; it is not an acceptable automatic upgrade. Do not expose development tooling as a production server. The workspace production-only audit also includes this optional peer chain. The pruned API artifact is audited separately and excludes it. Reassess this upstream issue on updates; no blanket audit suppression or speculative transitive override is installed.

Vite's native tsconfig resolution did not resolve the inherited aliases in this workspace during verification. The maintained vite-tsconfig-paths plugin is the narrow current integration; remove it when native resolution demonstrably covers the same setup.

Source-generation tool versions are locked by package-lock.json where installed; the shadcn additions were generated from its current base-nova registry. npm dependency ranges and lockfile updates are coordinated in one change, then consumer checks run. Dependency updates must reach each deployed image, not only main.

Nx 23.2 lockfile pruning omits content-type 1.0.5 in this nested dependency tree. `package:api` uses npm's lock normalization, then `tools/check-deployment-lock.mjs <package directory>` checks every registry package version/integrity against the single approved workspace lock. It refuses new package bytes and workspace links resolving outside the package. This is a narrow packaging exception, not a second maintained lock or custom dependency resolver; remove normalization and its check when Nx pruning passes a clean npm ci unaided.
