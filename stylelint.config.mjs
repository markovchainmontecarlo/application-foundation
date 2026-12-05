import { architectureStylelintConfig } from '@application-foundation/eslint-plugin-architecture/nx';

// Color ownership for repository stylesheets, derived from native Nx project tags;
// see tools/eslint-plugin-architecture/README.md. Root `npm run lint` runs it after
// the Nx lint targets have computed the project graph.
export default architectureStylelintConfig();
