# Layouts: page composition and application shells

**Page composition** is how a screen arranges its own content. An **application shell** is the frame around every screen of a route family: header, navigation, the page column and optional side panels. The application's feature library owns both; there is no shared layout library or layout DSL.

**Requirements:** [styling ownership](../../../../openspec/specs/architecture/foundation/styling-ownership/spec.md) (“Utilities own ordinary layout”, “Custom CSS is limited to what utilities cannot express clearly”, “Feature code owns composition and shared UI owns controls”, “Stylesheets source the libraries they render”).

## Compose a page

- Edit the screen in the application's feature library (`apps/<product>/libs/frontend/feature/src/`) with Tailwind utilities: grid, flex, spacing, widths and responsive prefixes.
- Use Tailwind's default breakpoints, or the application's own breakpoints declared in an `@theme` block of its stylesheet.
- Keep page structure in markup. Add CSS to the application stylesheet only for what utilities cannot express clearly.
- Reuse shared controls inside the composition ([components](components.md)); do not draw new controls for layout reasons.

## Author an application shell layout

The initial `app` ships no shell: [`product-feature.tsx`](../../../../apps/app/libs/frontend/feature/src/product-feature.tsx) renders a single anonymous `<main>`, and [`tests/app.spec.ts`](../../../../tests/app.spec.ts) asserts that the landing page has no banner, navigation or complementary landmark. Adding a shell to that page is a requirement change; update the test with it.

1. **Layout route.** Write the shell as a component in the feature library and use it as a React Router layout route (`react-router-dom` is installed): a parent route whose element is the shell, with the pages as child routes. The app's `src/main.tsx` stays composition only: it mounts the router and the route tree the feature exports.
2. **Stable outlet and page column.** Render the child route through one `<Outlet/>` at a fixed position in the shell's tree, inside a page column that keeps the same parent across breakpoints and layout changes. Rearrange header, navigation and panels with CSS grid areas and responsive utilities rather than by moving the outlet between branches; moving it remounts the page and loses typed input, focus and scroll.
3. **Landmarks.** Use one `<header>` (banner), a labelled `<nav>`, exactly one `<main>` around the page column, an optional `<aside>` and `<footer>`. Pages rendered inside the shell do not add their own `<main>`. Keep a skip link or a logical focus order to the page content.
4. **Signed-in shells.** Wrap the layout route's element in `AccountGate` from `@application-foundation/shared-account` when every child requires an account; keep public routes outside it. The API enforces the product grant regardless.
5. **Several layouts.** When the application offers more than one shell arrangement, define a union type of layout ids and select every difference through exhaustive maps typed `Record<Layout, …>` (header presentation, navigation placement, panel presentation, geometry classes), so TypeScript rejects a layout missing from any map. Read the layout id only in those maps, not through scattered `layout === '…'` comparisons, and keep the outlet position identical in every entry.
6. **Stylesheet sources.** When the shell renders components from another library, add an `@source` line for it to the application stylesheet so Tailwind generates its utilities.

## Checks

`npx nx lint <product>-feature`, `npm run lint`, the application's `build` and `typecheck` targets, and browser checks of the shell at desktop and phone widths: landmarks and accessible names, keyboard reachability of the navigation, and, where layouts or breakpoints change, that typed input and scroll in the page column survive. See [verification](verification.md).
