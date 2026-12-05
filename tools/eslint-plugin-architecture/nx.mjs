import { fileURLToPath } from 'node:url';
import devkit from '@nx/devkit';
import { derivePolicy, projectsFromGraph } from './policy.mjs';
import plugin, { SOURCE_FILES, backendConfigs, ruleConfig } from './index.mjs';

const STYLELINT_PLUGIN = fileURLToPath(new URL('./stylelint.mjs', import.meta.url));
const MISSING_GRAPH_HINT = 'Run lint through Nx (npm run lint) so the graph is computed first.';

/** Imports of ESLint configuration files are permitted across projects. */
const ALLOWED_IMPORTS = ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'];

/**
 * @param {unknown} error
 */
function firstLine(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim().split('\n')[0];
}

/**
 * Builds the repository architecture flat config from the native Nx project graph.
 *
 * Without a readable graph the returned config fails every linted file through
 * `architecture/policy-integrity` instead of omitting the boundary policy. Project
 * file globs use the workspace root as their base so project-level configs that
 * spread the root config apply the same policy.
 *
 * @param {{ graph?: Parameters<typeof projectsFromGraph>[0], workspaceRoot?: string }} [options]
 * @returns {import('eslint').Linter.Config[]}
 */
export function architectureConfig(options = {}) {
  const workspaceRoot = options.workspaceRoot ?? devkit.workspaceRoot;
  const pluginConfig = { name: 'architecture/plugin', plugins: { architecture: plugin } };
  let projects;
  try {
    projects = projectsFromGraph(options.graph ?? devkit.readCachedProjectGraph());
  } catch (error) {
    return [
      pluginConfig,
      {
        name: 'architecture/missing-project-graph',
        files: ['**/*'],
        rules: {
          'architecture/policy-integrity': [
            'error',
            {
              reason: `the native Nx project graph is unavailable (${firstLine(error)}). ${MISSING_GRAPH_HINT}`,
            },
          ],
        },
      },
    ];
  }

  const policy = derivePolicy(projects);
  /** @type {import('eslint').Linter.Config[]} */
  const config = [
    pluginConfig,
    {
      name: 'architecture/module-boundaries',
      files: ['**/*.ts', '**/*.tsx'],
      rules: {
        '@nx/enforce-module-boundaries': [
          'error',
          {
            enforceBuildableLibDependency: true,
            allow: ALLOWED_IMPORTS,
            depConstraints: policy.depConstraints,
          },
        ],
      },
    },
  ];
  if (policy.presentationRoots.length > 0) {
    config.push({
      name: 'architecture/presentation',
      basePath: workspaceRoot,
      files: policy.presentationRoots.map((root) => `${root}/**/*.{tsx,jsx}`),
      ignores: ['**/*.{spec,test}.{tsx,jsx}'],
      rules: { 'architecture/no-transport-in-presentation': 'error' },
    });
  }
  const under = (/** @type {string[]} */ roots) => roots.map((root) => `${root}/${SOURCE_FILES}`);
  config.push(
    ...ruleConfig({ name: 'architecture/thin-app', basePath: workspaceRoot, files: under(policy.appRoots), rules: { 'architecture/thin-app': 'error' } }),
    ...backendConfigs(policy.apiRoots.map((root) => `${root}/src`), workspaceRoot),
    ...ruleConfig({
      name: 'architecture/data-access-contracts',
      basePath: workspaceRoot,
      files: under(policy.dataAccessRoots),
      rules: { 'architecture/ui-owned-contracts': 'error', '@typescript-eslint/explicit-module-boundary-types': 'error' },
    }),
    ...ruleConfig({ name: 'architecture/no-raw-color', basePath: workspaceRoot, files: under(policy.frontendRoots), rules: { 'architecture/no-raw-color': 'error' } }),
  );
  if (policy.domainRoots.length > 0) {
    config.push({
      name: 'architecture/pure-domain',
      basePath: workspaceRoot,
      files: policy.domainRoots.map((root) => `${root}/${SOURCE_FILES}`),
      rules: { 'architecture/pure-domain': 'error' },
    });
  }
  for (const problem of policy.problems) {
    config.push({
      name: `architecture/policy-integrity/${problem.project}`,
      basePath: workspaceRoot,
      files: [`${problem.root}/${SOURCE_FILES}`],
      rules: { 'architecture/policy-integrity': ['error', { reason: problem.reason }] },
    });
  }
  return config;
}

/**
 * Builds the Stylelint configuration for repository stylesheets from the same native
 * Nx tags: every stylesheet refuses raw colors, except primitive declarations named
 * `--<scope>-*` in the `src/styles.css` of each frontend `type:app`/`type:ui`
 * project and `--<id>-*` in a frontend project's skin `src/styles/skins/<id>.css`. Without a readable graph every stylesheet fails instead of being skipped.
 *
 * @param {{ graph?: Parameters<typeof projectsFromGraph>[0] }} [options]
 * @returns {import('stylelint').Config}
 */
export function architectureStylelintConfig(options = {}) {
  const rule = 'architecture/color-ownership';
  let projects;
  try {
    projects = projectsFromGraph(options.graph ?? devkit.readCachedProjectGraph());
  } catch (error) {
    return {
      plugins: [STYLELINT_PLUGIN],
      rules: { [rule]: [true, { unavailable: `the native Nx project graph is unavailable (${firstLine(error)}). ${MISSING_GRAPH_HINT}` }] },
    };
  }
  const policy = derivePolicy(projects);
  return {
    plugins: [STYLELINT_PLUGIN],
    rules: { [rule]: true },
    overrides: [
      ...policy.themes.map(({ stylesheet, primitivePrefix }) => ({
        files: [stylesheet],
        rules: { [rule]: [true, { primitivePrefix }] },
      })),
      ...policy.skins.map((skins) => ({
        files: [skins],
        rules: { [rule]: [true, { primitivePrefixFromFile: true }] },
      })),
    ],
  };
}
