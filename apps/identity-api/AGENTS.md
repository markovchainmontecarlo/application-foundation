# Platform identity application

Read [root](../../AGENTS.md) and [shared identity usage](../../libs/shared/identity/AGENTS.md). This app only bootstraps the shared module; it owns no product business data. Run `nx run-many -t build,typecheck -p identity-api` and `npm run test:e2e` with local services.
