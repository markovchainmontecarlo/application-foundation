import nx from '@nx/eslint-plugin';
import { architectureConfig } from '@application-foundation/eslint-plugin-architecture/nx';

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
      "ignores": [
        "**/dist/**",
        "**/node_modules/**",
        "**/.nx/**",
        "**/generated/**",
        "**/schema.d.ts",
        "handoffs/**",
        "**/vite.config.*.timestamp*"
      ]
  },
  // Architecture boundaries derived from native Nx project tags; see
  // tools/eslint-plugin-architecture/README.md.
  ...architectureConfig(),
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
];
