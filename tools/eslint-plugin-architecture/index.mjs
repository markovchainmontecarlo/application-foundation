import importPlugin from 'eslint-plugin-import';
import metadata from './package.json' with { type: 'json' };
import backendLayers from './rules/backend-layers.mjs';
import noRawColor from './rules/no-raw-color.mjs';
import noTransportInPresentation from './rules/no-transport-in-presentation.mjs';
import policyIntegrity from './rules/policy-integrity.mjs';
import pureDomain from './rules/pure-domain.mjs';
import thinApp from './rules/thin-app.mjs';
import uiOwnedContracts from './rules/ui-owned-contracts.mjs';

/** ESLint plugin registered under the `architecture` namespace. */
const plugin = {
  meta: { name: metadata.name, version: metadata.version },
  rules: {
    'no-transport-in-presentation': noTransportInPresentation,
    'pure-domain': pureDomain,
    'policy-integrity': policyIntegrity,
    'thin-app': thinApp,
    'backend-layers': backendLayers,
    'no-raw-color': noRawColor,
    'ui-owned-contracts': uiOwnedContracts,
  },
};

export default plugin;

export const SOURCE_FILES = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';
const TEST_FILES = ['**/*.{spec,test}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'];

/** Relative imports each backend layer refuses, keyed by the importing layer. */
const LAYER_EDGES = [
  {
    target: 'domain',
    from: ['application', 'transport', 'infrastructure', 'composition'],
    message: 'Domain code stays inward: it cannot import application, transport, infrastructure or composition modules.',
  },
  {
    target: 'application',
    from: ['transport', 'infrastructure', 'composition'],
    message:
      'Application code depends on domain rules and its own ports. Implement the port in infrastructure and bind it in composition instead of importing it here.',
  },
  {
    target: 'transport',
    from: ['infrastructure', 'composition'],
    message:
      'Transport delegates to application use cases. Bind infrastructure to application ports in composition instead of importing it here.',
  },
  {
    target: 'infrastructure',
    from: ['transport', 'composition'],
    message: 'Infrastructure implements application ports and may only depend inward; composition binds it to transport.',
  },
];

/** @param {string | undefined} basePath */
const base = (basePath) => (basePath ? { basePath } : {});

/**
 * Backend layer checks for source roots containing `transport/`, `application/`,
 * optional `domain/`, `infrastructure/` and `composition/` directories: package
 * dependencies per layer (`architecture/backend-layers`) and relative edges between
 * layers through the maintained `import/no-restricted-paths` rule.
 *
 * @param {string[]} sourceRoots root-relative directories such as `libs/shop/api/src`
 * @param {string} [basePath] directory the roots are relative to (default: ESLint cwd)
 * @returns {import('eslint').Linter.Config[]}
 */
export function backendConfigs(sourceRoots, basePath) {
  if (sourceRoots.length === 0) return [];
  const files = sourceRoots.map((root) => `${root}/${SOURCE_FILES}`);
  return [
    { name: 'architecture/backend-layers', ...base(basePath), files, ignores: TEST_FILES, rules: { 'architecture/backend-layers': 'error' } },
    {
      name: 'architecture/backend-relative-edges',
      ...base(basePath),
      files,
      plugins: { import: importPlugin },
      settings: { 'import/resolver': { node: { extensions: ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'] } } },
      rules: {
        'import/no-restricted-paths': [
          'error',
          {
            ...(basePath ? { basePath } : {}),
            zones: sourceRoots.flatMap((root) =>
              LAYER_EDGES.map((edge) => ({
                target: `./${root}/${edge.target}`,
                from: [...edge.from.map((layer) => `./${root}/${layer}`), `./${root}/index.ts`],
                message: edge.message,
              })),
            ),
          },
        ],
      },
    },
  ];
}

/**
 * Selects the architecture source rules for explicitly owned file sets.
 *
 * @param {{ files: string[], name: string, rules: Record<string, 'error'>, ignores?: string[], basePath?: string }} selection
 * @returns {import('eslint').Linter.Config[]}
 */
export function ruleConfig({ files, name, rules, ignores = TEST_FILES, basePath }) {
  return files.length ? [{ name, ...base(basePath), files, ignores, rules }] : [];
}

/**
 * Portable opt-in config: consumers select the source locations that own each
 * responsibility; omitted selections enable no rule.
 *
 * `dataAccessFiles` also enables `@typescript-eslint/explicit-module-boundary-types`,
 * so the consumer must register the typescript-eslint plugin.
 *
 * @param {{
 *   presentationFiles?: string[],
 *   domainFiles?: string[],
 *   appFiles?: string[],
 *   backendSourceRoots?: string[],
 *   dataAccessFiles?: string[],
 *   styledFiles?: string[],
 * }} [selection]
 * @returns {import('eslint').Linter.Config[]}
 */
export function recommendedConfig({
  presentationFiles = [],
  domainFiles = [],
  appFiles = [],
  backendSourceRoots = [],
  dataAccessFiles = [],
  styledFiles = [],
} = {}) {
  return [
    { name: 'architecture/plugin', plugins: { architecture: plugin } },
    ...ruleConfig({
      name: 'architecture/presentation',
      files: presentationFiles,
      ignores: ['**/*.{spec,test}.{tsx,jsx}'],
      rules: { 'architecture/no-transport-in-presentation': 'error' },
    }),
    ...ruleConfig({ name: 'architecture/pure-domain', files: domainFiles, ignores: [], rules: { 'architecture/pure-domain': 'error' } }),
    ...ruleConfig({ name: 'architecture/thin-app', files: appFiles, rules: { 'architecture/thin-app': 'error' } }),
    ...backendConfigs(backendSourceRoots),
    ...ruleConfig({
      name: 'architecture/data-access-contracts',
      files: dataAccessFiles,
      rules: { 'architecture/ui-owned-contracts': 'error', '@typescript-eslint/explicit-module-boundary-types': 'error' },
    }),
    ...ruleConfig({ name: 'architecture/no-raw-color', files: styledFiles, rules: { 'architecture/no-raw-color': 'error' } }),
  ];
}
