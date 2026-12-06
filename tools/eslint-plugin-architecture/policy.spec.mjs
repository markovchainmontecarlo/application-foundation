import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import eslint from 'eslint';
import nx from '@nx/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import { afterAll, describe, expect, it } from 'vitest';
import { architectureConfig, architectureStylelintConfig } from './nx.mjs';
import { LAYER_CONSTRAINTS, PLATFORM_CONSTRAINTS, derivePolicy, projectsFromGraph } from './policy.mjs';

/**
 * Builds a native-shaped project graph from `[name, root, tags]` entries.
 * @param {Array<[string, string, string[]]>} projects
 */
function graphOf(projects) {
  return {
    nodes: Object.fromEntries(
      projects.map(([name, root, tags]) => [name, { name, type: 'lib', data: { root, tags } }]),
    ),
    dependencies: {},
  };
}

const graph = graphOf([
  ['new-product-web', 'apps/new-product-web', ['scope:new-product', 'platform:frontend', 'type:app']],
  ['new-product-feature', 'libs/new-product/feature', ['scope:new-product', 'platform:frontend', 'type:feature']],
  ['new-product-data-access', 'libs/new-product/data-access', ['scope:new-product', 'platform:frontend', 'type:data-access']],
  ['new-product-api-client', 'libs/new-product/api-client', ['scope:new-product', 'platform:frontend', 'type:api-client']],
  ['new-product-feature-api', 'libs/new-product/api', ['scope:new-product', 'platform:backend', 'type:api']],
  ['new-product-domain', 'libs/new-product/domain', ['scope:new-product', 'platform:neutral', 'type:domain']],
  ['shared-ui', 'libs/shared/ui', ['scope:shared', 'platform:frontend', 'type:ui']],
]);

describe('policy derivation from native project tags', () => {
  it('derives an own-scope-plus-shared constraint for every scope tag without a product list', () => {
    const { depConstraints } = derivePolicy(projectsFromGraph(graph));
    expect(depConstraints).toContainEqual({
      sourceTag: 'scope:new-product',
      onlyDependOnLibsWithTags: ['scope:new-product', 'scope:shared'],
    });
    expect(depConstraints).toContainEqual({ sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] });
    for (const constraint of PLATFORM_CONSTRAINTS) expect(depConstraints).toContainEqual(constraint);
    expect(depConstraints).toContainEqual({ sourceTag: 'type:domain', onlyDependOnLibsWithTags: ['type:domain'] });
  });

  it('adds a scope as soon as a project carries its tag', () => {
    const extended = graphOf([
      ...Object.values(graph.nodes).map((node) => /** @type {[string, string, string[]]} */ ([node.name, node.data.root, node.data.tags])),
      ['later-web', 'apps/later-web', ['scope:later', 'platform:frontend', 'type:app']],
    ]);
    const scopes = derivePolicy(projectsFromGraph(extended)).depConstraints.map((constraint) => constraint.sourceTag);
    expect(scopes).toContain('scope:later');
    expect(derivePolicy(projectsFromGraph(graph)).depConstraints.map((constraint) => constraint.sourceTag)).not.toContain(
      'scope:later',
    );
  });

  it('classifies presentation and domain projects from platform and type tags', () => {
    const policy = derivePolicy(projectsFromGraph(graph));
    expect(policy.presentationRoots).toEqual([
      'apps/new-product-web',
      'libs/new-product/feature',
      'libs/shared/ui',
    ]);
    expect(policy.domainRoots).toEqual(['libs/new-product/domain']);
    expect(policy.problems).toEqual([]);
  });

  it('reports projects without exactly one scope and platform tag', () => {
    const policy = derivePolicy(
      projectsFromGraph(
        graphOf([
          ['untagged', 'libs/untagged', []],
          ['two-scopes', 'libs/two-scopes', ['scope:a', 'scope:b', 'platform:frontend']],
        ]),
      ),
    );
    expect(policy.problems.map((problem) => problem.project)).toEqual(['two-scopes', 'untagged']);
    expect(policy.problems[1].reason).toContain('exactly one scope:* tag (found 0)');
    expect(policy.problems[1].reason).toContain('exactly one platform:* tag (found 0)');
  });

  it('diagnoses unsupported platforms while allowing all supported platforms', () => {
    for (const platform of ['frontend', 'backend', 'neutral', 'fronted']) {
      const policy = derivePolicy([{ name: 'probe', root: 'libs/probe', tags: ['scope:probe', `platform:${platform}`, 'type:util'] }]);
      if (platform === 'fronted') expect(policy.problems[0]?.reason).toContain('platform:frontend');
      else expect(policy.problems).toEqual([]);
    }
  });

  it('refuses an empty project graph', () => {
    expect(() => projectsFromGraph({ nodes: {} })).toThrow('contains no projects');
  });
});

describe('architecture flat config', () => {
  const workspaceRoot = process.cwd();

  /**
   * Lints virtual source through ESLint with the derived config, as a project-level
   * config would: the ESLint working directory is the project root, not the workspace.
   * @param {object} graphInput
   * @param {string} projectDirectory existing directory used as the ESLint cwd
   * @param {string} filePath workspace-relative virtual file
   * @param {string} code
   */
  async function lintAs(graphInput, projectDirectory, filePath, code) {
    const engine = new eslint.ESLint({
      cwd: join(workspaceRoot, projectDirectory),
      overrideConfigFile: true,
      overrideConfig: [
        ...nx.configs['flat/base'],
        ...nx.configs['flat/typescript'],
        { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser: tsParser } },
        ...architectureConfig({ graph: /** @type {any} */ (graphInput), workspaceRoot }),
      ],
    });
    const [result] = await engine.lintText(code, { filePath: join(workspaceRoot, filePath) });
    return result.messages.filter((message) => message.ruleId?.startsWith('architecture/'));
  }

  const realRoots = graphOf([
    ['demo-feature', 'libs/demo/frontend/feature', ['scope:demo', 'platform:frontend', 'type:feature']],
    ['demo-data-access', 'libs/demo/frontend/data-access', ['scope:demo', 'platform:frontend', 'type:data-access']],
    ['demo-domain', 'libs/demo/api', ['scope:demo', 'platform:neutral', 'type:domain']],
    ['demo-untagged', 'libs/demo/frontend/api-client', ['platform:frontend']],
  ]);
  const view = "import { client } from '@application-foundation/api-client/demo';\nexport const View = () => <p>{String(client)}</p>;\n";

  it('applies the presentation rule to tagged project files when linted from the project directory', async () => {
    const messages = await lintAs(realRoots, 'libs/demo/frontend/feature', 'libs/demo/frontend/feature/src/view.tsx', view);
    expect(messages.map((message) => message.ruleId)).toEqual(['architecture/no-transport-in-presentation']);
  });

  it('exempts data-access projects and test files from the presentation rule', async () => {
    expect(
      await lintAs(realRoots, 'libs/demo/frontend/data-access', 'libs/demo/frontend/data-access/src/provider.tsx', view),
    ).toEqual([]);
    expect(
      await lintAs(realRoots, 'libs/demo/frontend/feature', 'libs/demo/frontend/feature/src/view.spec.tsx', view),
    ).toEqual([]);
  });

  it('applies the pure-domain rule only to type:domain projects', async () => {
    const code = "import { Injectable } from '@nestjs/common';\nexport const x = Injectable;\n";
    const domain = await lintAs(realRoots, 'libs/demo/api', 'libs/demo/api/src/note.ts', code);
    expect(domain.map((message) => message.ruleId)).toEqual(['architecture/pure-domain']);
    expect(await lintAs(realRoots, 'libs/demo/frontend/feature', 'libs/demo/frontend/feature/src/note.ts', code)).toEqual([]);
  });

  it('fails files of a project whose tags cannot derive a policy', async () => {
    const messages = await lintAs(
      realRoots,
      'libs/demo/frontend/api-client',
      'libs/demo/frontend/api-client/src/client.ts',
      'export const x = 1;\n',
    );
    expect(messages.map((message) => message.ruleId)).toEqual(['architecture/policy-integrity']);
    expect(messages[0].message).toContain('"demo-untagged" needs exactly one scope:* tag');
  });

  it('fails every file when no project graph is available instead of skipping the policy', async () => {
    const messages = await lintAs(
      { nodes: {} },
      'libs/demo/frontend/feature',
      'libs/demo/frontend/feature/src/view.tsx',
      view,
    );
    expect(messages.map((message) => message.ruleId)).toEqual(['architecture/policy-integrity']);
    expect(messages[0].message).toContain('native Nx project graph is unavailable');
  });
});

describe('layer policy from native type tags', () => {
  const layered = graphOf([
    ['shop-web', 'apps/shop-web', ['scope:shop', 'platform:frontend', 'type:app']],
    ['shop-api', 'apps/shop-api', ['scope:shop', 'platform:backend', 'type:app']],
    ['shop-feature', 'libs/shop/frontend/feature', ['scope:shop', 'platform:frontend', 'type:feature']],
    ['shop-data-access', 'libs/shop/frontend/data-access', ['scope:shop', 'platform:frontend', 'type:data-access']],
    ['shop-api-client', 'libs/shop/frontend/api-client', ['scope:shop', 'platform:frontend', 'type:api-client']],
    ['shop-feature-api', 'libs/shop/api', ['scope:shop', 'platform:backend', 'type:api']],
    ['shared-ui', 'libs/shared/ui', ['scope:shared', 'platform:frontend', 'type:ui']],
    ['shared-identity', 'libs/shared/identity', ['scope:shared', 'platform:backend', 'type:infrastructure']],
  ]);

  it('requires exactly one type tag on every project', () => {
    const policy = derivePolicy(
      projectsFromGraph(graphOf([['untyped', 'libs/untyped', ['scope:a', 'platform:frontend']]])),
    );
    expect(policy.problems[0].reason).toContain('exactly one type:* tag (found 0)');
  });

  it('derives the frontend and backend layer matrix', () => {
    const { depConstraints } = derivePolicy(projectsFromGraph(layered));
    for (const constraint of LAYER_CONSTRAINTS) expect(depConstraints).toContainEqual(constraint);
    const allowed = (tag) => depConstraints.find((constraint) => constraint.sourceTag === tag)?.onlyDependOnLibsWithTags;
    expect(allowed('type:feature')).toEqual(expect.arrayContaining(['type:feature', 'type:ui', 'type:data-access']));
    expect(allowed('type:feature')).not.toContain('type:api-client');
    expect(allowed('type:data-access')).toEqual(expect.arrayContaining(['type:api-client', 'type:util']));
    expect(allowed('type:data-access')).not.toContain('type:feature');
    expect(allowed('type:ui')).not.toEqual(expect.arrayContaining(['type:feature']));
    expect(allowed('type:ui')).not.toContain('type:data-access');
    expect(allowed('type:api')).toEqual(expect.arrayContaining(['type:infrastructure']));
  });

  it('classifies application, backend, data-access, frontend and theme owners', () => {
    const policy = derivePolicy(projectsFromGraph(layered));
    expect(policy.appRoots).toEqual(['apps/shop-api', 'apps/shop-web']);
    expect(policy.apiRoots).toEqual(['libs/shop/api']);
    expect(policy.dataAccessRoots).toEqual(['libs/shop/frontend/data-access']);
    expect(policy.frontendRoots).toEqual([
      'apps/shop-web',
      'libs/shared/ui',
      'libs/shop/frontend/api-client',
      'libs/shop/frontend/data-access',
      'libs/shop/frontend/feature',
    ]);
    expect(policy.themes).toEqual([
      { stylesheet: 'apps/shop-web/src/styles.css', primitivePrefix: 'shop' },
      { stylesheet: 'libs/shared/ui/src/styles.css', primitivePrefix: 'shared' },
    ]);
    expect(policy.skins).toContain('libs/shared/ui/src/styles/skins/*.css');
    expect(policy.skins).not.toContain('libs/shop/api/src/styles/skins/*.css');
  });

  it('derives Stylelint theme overrides from the same tags', () => {
    const config = architectureStylelintConfig({ graph: layered });
    expect(config.rules).toEqual({ 'architecture/color-ownership': true });
    expect(config.overrides).toContainEqual({
      files: ['apps/shop-web/src/styles.css'],
      rules: { 'architecture/color-ownership': [true, { primitivePrefix: 'shop' }] },
    });
    expect(config.overrides).toContainEqual({
      files: ['libs/shared/ui/src/styles/skins/*.css'],
      rules: { 'architecture/color-ownership': [true, { primitivePrefixFromFile: true }] },
    });
  });

  it('fails every stylesheet when no project graph is available', () => {
    const config = architectureStylelintConfig({ graph: { nodes: {} } });
    expect(config.rules['architecture/color-ownership'][1].unavailable).toContain('project graph');
  });
});

describe('layered flat config through ESLint', () => {
  const workspace = mkdtempSync(join(tmpdir(), 'architecture-layers-'));
  const graphInput = graphOf([
    ['shop-feature-api', 'libs/shop/api', ['scope:shop', 'platform:backend', 'type:api']],
    ['shop-web', 'apps/shop-web', ['scope:shop', 'platform:frontend', 'type:app']],
    ['shop-data-access', 'libs/shop/frontend/data-access', ['scope:shop', 'platform:frontend', 'type:data-access']],
  ]);
  const files = {
    'libs/shop/api/src/index.ts': "export * from './composition/module';\n",
    'libs/shop/api/src/infrastructure/store.ts': 'export const store = { list: async () => [] as string[] };\n',
    'libs/shop/api/src/application/list.ts': "export type Reader = () => Promise<string[]>;\nexport const list = (read: Reader) => read();\n",
    'libs/shop/api/src/domain/rule.ts': 'export const valid = (value: string) => value.length > 0;\n',
    'libs/shop/api/src/transport/controller.ts': 'export const handle = () => 1;\n',
  };
  for (const [file, code] of Object.entries(files)) {
    mkdirSync(join(workspace, file, '..'), { recursive: true });
    writeFileSync(join(workspace, file), code);
  }
  afterAll(() => rmSync(workspace, { recursive: true, force: true }));

  it('rejects own public barrel imports from internal layers', async () => {
    for (const layer of ['application', 'domain', 'transport', 'infrastructure']) {
      const messages = await lintIn(`libs/shop/api/src/${layer}/probe.ts`, "import { ProductApiModule } from '../index'; export const value = ProductApiModule;\n");
      expect(messages.map(m => m.ruleId)).toContain('import/no-restricted-paths');
    }
  });

  /** @param {string} file @param {string} code */
  async function lintIn(file, code) {
    const engine = new eslint.ESLint({
      cwd: workspace,
      overrideConfigFile: true,
      overrideConfig: [
        ...nx.configs['flat/base'],
        { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser: tsParser } },
        ...nx.configs['flat/typescript'],
        ...architectureConfig({ graph: /** @type {any} */ (graphInput), workspaceRoot: workspace }),
      ],
    });
    const [result] = await engine.lintText(code, { filePath: join(workspace, file) });
    return result.messages.filter((message) => message.severity === 2);
  }

  it.each([
    ['application importing infrastructure', 'libs/shop/api/src/application/use.ts', "import { store } from '../infrastructure/store';\nexport const x = store;\n"],
    ['domain importing application', 'libs/shop/api/src/domain/use.ts', "import { list } from '../application/list';\nexport const x = list;\n"],
    ['transport importing infrastructure', 'libs/shop/api/src/transport/use.ts', "import { store } from '../infrastructure/store';\nexport const x = store;\n"],
    ['infrastructure importing transport', 'libs/shop/api/src/infrastructure/use.ts', "import { handle } from '../transport/controller';\nexport const x = handle;\n"],
  ])('refuses %s through a relative path', async (_case, file, code) => {
    const messages = await lintIn(file, code);
    expect(messages.map((message) => message.ruleId)).toEqual(['import/no-restricted-paths']);
    expect(messages[0].message).toMatch(/composition|inward|port/);
  });

  it('permits composition wiring and inward application imports', async () => {
    expect(
      await lintIn(
        'libs/shop/api/src/composition/module.ts',
        "import { store } from '../infrastructure/store';\nimport { list } from '../application/list';\nimport { handle } from '../transport/controller';\nexport const wired = () => [list(store.list), handle];\n",
      ),
    ).toEqual([]);
    expect(
      await lintIn('libs/shop/api/src/infrastructure/adapter.ts', "import type { Reader } from '../application/list';\nimport { valid } from '../domain/rule';\nexport const read: Reader = async () => ['a'].filter(valid);\n"),
    ).toEqual([]);
  });

  it('applies thin-app, presentation color and data-access contract rules by tag', async () => {
    const app = await lintIn('apps/shop-web/src/app/app.tsx', "import { useQuery } from '@tanstack/react-query';\nexport const App = () => <p className=\"text-red-500\">{String(useQuery)}</p>;\n");
    expect(app.map((message) => message.ruleId).sort()).toEqual(['architecture/no-raw-color', 'architecture/thin-app']);
    const dataAccess = await lintIn('libs/shop/frontend/data-access/src/index.ts', 'export function useThing() { return 1; }\n');
    expect(dataAccess.map((message) => message.ruleId)).toEqual(['@typescript-eslint/explicit-module-boundary-types']);
  });
});
