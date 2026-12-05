import base from '../../eslint.config.mjs';

export default [
  ...base,
  // Seeded graph fixtures hold deliberate violations; dependency-graph.spec.mjs cruises them.
  { ignores: ['fixtures/**'] },
];
