# Local SEO checks

This checks technical discovery on local production output. It does not claim whole-product acceptance, ranking, indexing or editorial quality.

## Run

From the repository root, after `npm ci`:

```sh
npm run seo
npx nx run app-web:seo
npx nx affected -t seo --base=origin/main --head=HEAD
npx nx run seo:test
```

Application SEO targets depend on their production build. Vite preview starts on an ephemeral loopback port and is closed when inspection finishes. No published domain or browser binary is needed for the core SEO target. Inspection does not fetch external URLs.

The initial `app` (`authenticated-app` audience) and generated previews enforce noindex; no application serves `public-search` pages, so the checker's own fixture tests cover public-page rules. Empty preview sitemaps prevent SPA fallback HTML from masquerading as sitemap XML; robots permits crawling so noindex can be observed.

## Add a consumer

Add a `seo.json` and an ordinary Nx target, following an existing app. Mark an `implicitDependencies` relationship to `seo` so a shared checker change affects consumers. Dependencies/source inputs still belong to the application graph. HTTP checks are deliberately uncached.

```json
{
  "name": "example-web",
  "publicOrigin": "https://example.test",
  "defaultAudience": "public-search",
  "artifactDir": "dist/apps/example-web",
  "viteConfig": "apps/example-web/vite.config.mts"
}
```

Paths are workspace-root-relative. Indexable pages require publicOrigin, an expectation only: the checker fetches localhost and compares canonical/sitemap values with the public origin. It maps same-origin links back to localhost. Public-origin configuration must come from the product's existing owner when dynamically configured; generated JSON may feed this CLI.

`routes` adds exact normalized route paths and overrides the default audience, content selector (default `main`) or required structured-data types. There is no glob precedence or rules suppression language. Canonical inventory paths must already be final URLs: redirected inventory entries fail. Static `index.html` becomes `/`; nested `index.html` becomes its directory route; other HTML files retain `.html`. If a host uses different rewriting, supply a native route inventory and omit artifactDir. An artifact-only filesystem check does not establish HTTP behavior; all runs here inspect locally served responses.

For server-rendered apps, supply `baseUrl` instead of `viteConfig` and a complete route inventory, exported by the app's existing route owner. Start/stop the native production server through the product's test facilities. Only `http://127.0.0.1:<port>` or `http://[::1]:<port>` origins are accepted. Do not configure remote proxies or provider-dependent rendering for local verification. Missing runtime prerequisites are failures, not waived checks.

Mixed products use a safe excluded default plus explicit public paths, or an explicit excluded override for private paths. An unlisted sitemap route fails inventory coverage. Dynamic/query routes and framework-specific rewriting need a product-owned inventory; this tool does not infer them from client routing code.

## Reports and failure behavior

Each target writes `artifacts/seo/<app>/report.json`, `report.md`, and `evidence/`. Evidence files contain the fetched path, status, headers and body. Keep the output ignored; it can contain application content. Do not run with live/private credentials. Reports reference exactly the response files used; older unreferenced files in the output directory are not current evidence.

A failed or not-verified check produces exit code 1. Setup/configuration/serve failure also writes a failing report. Pass means all applicable checks implemented in [inspect.ts](src/inspect.ts) passed for the declared inventory. It does not imply undiscovered routes were checked. Invalid XML/acquisition errors are not-verified; ordinary mismatches are fail. Missing sitemap is not-applicable only when no public routes exist.

The CI workflow runs `npm run seo` after verification and uploads `artifacts/seo` even when that step fails. The same target can be run through `nx affected` once the CI checkout has the required base/head history. Full runs are appropriate for this small initial inventory. JSON is intended for agent repair input; Markdown is the same facts for people. No score can offset a blocking defect.

## Deliberate limits

No public host requests, external link audits, live Search Console, field Core Web Vitals, schema vocabulary downloads, publishing or auto-repair. JSON syntax and declared type presence do not validate every schema property or business claim. Content presence does not prove useful copy. Empty alt may be correct or misleading; review it. Browser/security/performance checks remain separate and must not be inferred from SEO pass.

Resource limits are defined in [inspect.ts](src/inspect.ts) and yield incomplete failure when exceeded. Literal localhost IPs avoid DNS resolution for the fetch target. Redirects are handled manually and never followed to an external host. JSDOM never executes page scripts or loads subresources. The serving application itself must also be configured for local-only operation.
