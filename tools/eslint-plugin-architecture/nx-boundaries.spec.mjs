import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import eslint from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Integrated boundary policy: the real root flat config, the native Nx
 * enforce-module-boundaries rule and a project graph computed from this workspace.
 * The graph is built before linting so a missing cache cannot turn the native rule
 * into a silent pass; every refusal below must produce a diagnostic.
 */

const workspaceRoot = process.cwd();
const BOUNDARY_RULE = '@nx/enforce-module-boundaries';
const GRAPH_TIMEOUT = 600_000;
const LINT_TIMEOUT = 120_000;

/** @type {import('eslint').ESLint} */
let engine;
/** @type {{ nodes: Record<string, { data: { tags?: string[] } }> }} */
let graph;

beforeAll(async () => {
  // Load the Nx native binding in place and compute the graph in this process so the
  // on-disk cache read by the lint rules is written before linting.
  process.env['NX_SKIP_NATIVE_FILE_CACHE'] ??= 'true';
  process.env['NX_DAEMON'] = 'false';
  const devkitModule = await import('@nx/devkit');
  const devkit = devkitModule.default ?? devkitModule;
  await devkit.createProjectGraphAsync({ exitOnError: false });
  graph = devkit.readCachedProjectGraph();
  engine = new eslint.ESLint({ cwd: workspaceRoot });
}, GRAPH_TIMEOUT);

/**
 * @param {string} filePath workspace-relative virtual file inside a real project
 * @param {string} code
 */
async function lint(filePath, code) {
  const [result] = await engine.lintText(code, { filePath: join(workspaceRoot, filePath) });
  return result.messages;
}

/** @param {Awaited<ReturnType<typeof lint>>} messages @param {string} ruleId */
function errorsFrom(messages, ruleId) {
  return messages.filter((message) => message.ruleId === ruleId && message.severity === 2);
}

describe('native project graph', () => {
  it('contains the tagged product, shared and plugin projects', () => {
    expect(graph.nodes['app-feature']?.data.tags).toContain('scope:app');
    expect(graph.nodes['shared-ui']?.data.tags).toContain('scope:shared');
    expect(graph.nodes['eslint-plugin-architecture']?.data.tags).toContain('scope:shared');
  });

  it(
    'derives the product scope constraint from tags rather than a list in the root config',
    async () => {
      const rootConfig = readFileSync(join(workspaceRoot, 'eslint.config.mjs'), 'utf8');
      expect(rootConfig).not.toContain('scope:app');
      const config = await engine.calculateConfigForFile(
        join(workspaceRoot, 'libs/app/frontend/feature/src/index.ts'),
      );
      const [, options] = config.rules[BOUNDARY_RULE];
      expect(options.depConstraints).toContainEqual({
        sourceTag: 'scope:app',
        onlyDependOnLibsWithTags: ['scope:app', 'scope:shared'],
      });
      expect(options.enforceBuildableLibDependency).toBe(true);
    },
    LINT_TIMEOUT,
  );
});

describe('native Nx boundaries through the root config', () => {
  // Cross-product refusal between two product scopes is exercised in the real Nx
  // consumer of package-consumers.spec.mjs; this workspace has one product scope.
  it(
    'refuses a shared library importing product code',
    async () => {
      // The target must not depend on shared-ui: Nx reports a circular dependency
      // before tag constraints, which would hide the scope refusal under test.
      const messages = await lint(
        'libs/shared/ui/src/architecture-shared-to-product.ts',
        "import { api } from '@application-foundation/api-client/app';\nexport const client = api;\n",
      );
      const errors = errorsFrom(messages, BOUNDARY_RULE);
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('scope:shared');
    },
    LINT_TIMEOUT,
  );

  it(
    'refuses frontend code importing a backend library of the same product',
    async () => {
      const messages = await lint(
        'libs/app/frontend/feature/src/architecture-platform.ts',
        "import * as api from '@application-foundation/feature-api/app';\nexport const backend = api;\n",
      );
      const errors = errorsFrom(messages, BOUNDARY_RULE);
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('platform:frontend');
    },
    LINT_TIMEOUT,
  );

  it(
    'refuses a literal dynamic import of product code from a shared library',
    async () => {
      const messages = await lint(
        'libs/shared/ui/src/architecture-dynamic.ts',
        "export const load = () => import('@application-foundation/data-access/app');\n",
      );
      expect(errorsFrom(messages, BOUNDARY_RULE)).toHaveLength(1);
    },
    LINT_TIMEOUT,
  );

  it(
    'allows a feature to use its own data access and shared UI',
    async () => {
      const messages = await lint(
        'libs/app/frontend/feature/src/architecture-allowed.tsx',
        [
          "import { Button } from '@application-foundation/shared-ui';",
          "import * as profile from '@application-foundation/data-access/app';",
          'export const View = () => <Button>{String(Object.keys(profile).length)}</Button>;',
          '',
        ].join('\n'),
      );
      expect(messages.filter((message) => message.severity === 2)).toEqual([]);
    },
    LINT_TIMEOUT,
  );
});

describe('custom architecture rules through the root config', () => {
  it(
    'refuses the generated API client in a product presentation module',
    async () => {
      const messages = await lint(
        'libs/app/frontend/feature/src/architecture-transport.tsx',
        [
          "import * as transport from '@application-foundation/api-client/app';",
          'export const View = () => <p>{String(transport)}</p>;',
          '',
        ].join('\n'),
      );
      // The native type:feature constraint and the presentation rule both refuse it.
      expect(errorsFrom(messages, BOUNDARY_RULE).map((error) => error.message)).toEqual([
        expect.stringContaining('type:feature'),
      ]);
      const errors = errorsFrom(messages, 'architecture/no-transport-in-presentation');
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('data-access');
    },
    LINT_TIMEOUT,
  );

  it(
    'permits the generated API client in product data access',
    async () => {
      const messages = await lint(
        'libs/app/frontend/data-access/src/architecture-adapter.ts',
        [
          "import * as transport from '@application-foundation/api-client/app';",
          'export const adapter: object = transport;',
          '',
        ].join('\n'),
      );
      expect(messages.filter((message) => message.severity === 2)).toEqual([]);
    },
    LINT_TIMEOUT,
  );

  it(
    'derives an enforceable policy for every real project file',
    async () => {
      const messages = await lint('libs/app/frontend/feature/src/architecture-clean.ts', 'export const clean = true;\n');
      expect(errorsFrom(messages, 'architecture/policy-integrity')).toEqual([]);
    },
    LINT_TIMEOUT,
  );
});

describe('layer policy through the root config', () => {
  it('gives every project exactly one scope, platform and type tag', () => {
    for (const [name, node] of Object.entries(graph.nodes)) {
      if (node.data.root === '.') continue;
      const tags = node.data.tags ?? [];
      for (const prefix of ['scope:', 'platform:', 'type:'])
        expect(tags.filter((tag) => tag.startsWith(prefix)), `${name} ${prefix}`).toHaveLength(1);
    }
  });

  it(
    'refuses a feature importing generated transport even outside JSX',
    async () => {
      const messages = await lint(
        'libs/app/frontend/feature/src/architecture-layer.ts',
        "import { api } from '@application-foundation/api-client/app';\nexport const client = api;\n",
      );
      const errors = errorsFrom(messages, BOUNDARY_RULE);
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('type:feature');
    },
    LINT_TIMEOUT,
  );

  it(
    'refuses data access depending on a feature library',
    async () => {
      const messages = await lint(
        'libs/app/frontend/data-access/src/architecture-reverse.ts',
        "import { AccountGate } from '@application-foundation/shared-account';\nexport const gate = AccountGate;\n",
      );
      const errors = errorsFrom(messages, BOUNDARY_RULE);
      expect(errors).toHaveLength(1);
      expect(errors[0].message).toContain('type:data-access');
    },
    LINT_TIMEOUT,
  );

  it(
    'refuses application-owned query hooks and controllers',
    async () => {
      const web = await lint(
        'apps/app-web/src/architecture-hook.tsx',
        "import { useQuery } from '@tanstack/react-query';\nexport const View = () => <p>{String(useQuery)}</p>;\n",
      );
      expect(errorsFrom(web, 'architecture/thin-app')).toHaveLength(1);
      const api = await lint(
        'apps/app-api/src/app/architecture.controller.ts',
        "import { Controller } from '@nestjs/common';\n@Controller('x') export class X {}\n",
      );
      expect(errorsFrom(api, 'architecture/thin-app')).toHaveLength(1);
    },
    LINT_TIMEOUT,
  );

  it(
    'refuses a raw color in a product feature',
    async () => {
      const messages = await lint(
        'libs/app/frontend/feature/src/architecture-color.tsx',
        'export const View = () => <p className="text-red-500">x</p>;\n',
      );
      expect(errorsFrom(messages, 'architecture/no-raw-color')).toHaveLength(1);
    },
    LINT_TIMEOUT,
  );

  it(
    'accepts the actual application, data-access and backend source',
    async () => {
      const results = await engine.lintFiles(['apps/*/src/**/*.{ts,tsx}', 'libs/*/**/src/**/*.{ts,tsx}']);
      const errors = results.flatMap((result) =>
        result.messages
          .filter((message) => message.severity === 2)
          .map((message) => `${result.filePath.slice(workspaceRoot.length + 1)}:${message.line} ${message.ruleId} ${message.message}`),
      );
      expect(errors).toEqual([]);
    },
    GRAPH_TIMEOUT,
  );

  it(
    'accepts every repository stylesheet under the derived color ownership policy',
    async () => {
      const { architectureStylelintConfig } = await import('./nx.mjs');
      const stylelint = (await import('stylelint')).default;
      const { results } = await stylelint.lint({
        files: ['apps/**/*.css', 'libs/**/*.css'],
        cwd: workspaceRoot,
        config: architectureStylelintConfig({ graph }),
        configBasedir: workspaceRoot,
      });
      const warnings = results.flatMap((result) =>
        result.warnings.map((warning) => `${result.source}:${warning.line} ${warning.text}`),
      );
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(warnings).toEqual([]);
    },
    LINT_TIMEOUT,
  );
});

describe('repaired boundaries through the root configuration', () => {
  it('refuses separate generated exports and public class fields', async () => {
    for (const code of [
      "import type { components } from '@application-foundation/api-client/app'; export type { components as Model };",
      "import type { components } from '@application-foundation/api-client/app'; export class Note { dto!: components['schemas']['ProfileDto']; }",
    ]) expect(errorsFrom(await lint('libs/app/frontend/data-access/src/contract-probe.ts', code), 'architecture/ui-owned-contracts')).toHaveLength(1);
  }, LINT_TIMEOUT);
  it('refuses direct provider operations and own-barrel backend imports', async () => {
    for (const provider of ['nodemailer', 'stripe']) {
      const messages = await lint('libs/app/api/src/transport/provider-probe.ts', `import provider from '${provider}'; export const value = provider;`);
      expect(errorsFrom(messages, 'architecture/backend-layers')).toHaveLength(1);
    }
    const messages = await lint('libs/app/api/src/transport/barrel-probe.ts', "import { ProductApiModule } from '../index'; export const value = ProductApiModule;");
    expect(errorsFrom(messages, 'import/no-restricted-paths')).toHaveLength(1);
  }, LINT_TIMEOUT);
});
