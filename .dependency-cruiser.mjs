// File-graph architecture checks; rules and participating projects derive from Nx metadata.
// Run through `npm run lint` (Nx target eslint-plugin-architecture:lint-graph).
import { dependencyCruiserConfig } from './tools/eslint-plugin-architecture/dependency-cruiser.mjs';

export default dependencyCruiserConfig();
