import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { type Tree } from '@nx/devkit';
import { beforeAll, describe, it, expect } from 'vitest';
import product from './generator';
import schema from './schema.json';

// A full product composition runs the installed Nx React/Nest generators in
// memory: about 3.6s when module caches are warm and over 5s for the first
// (cold) composition in a worker under the root regression suite. Only the
// hooks/tests that perform a full composition receive this bound.
const COMPOSITION_TIMEOUT = 30_000;

// Root files the generator reads while composing. A real workspace already has
// them; the empty testing workspace does not, so seed the minimum needed to run
// the full composition in memory.
function seedWorkspace(): Tree {
  const tree = createTreeWithEmptyWorkspace();
  // Version ranges mirror the workspace so native generator floors (notably the
  // NestJS version assertion) are satisfied; only the string is copied forward.
  const dependencies: Record<string, string> = {
    '@nestjs/common': '^11.2.3',
    '@nestjs/core': '^11.2.3',
    '@nestjs/platform-express': '^11.2.3',
    '@nestjs/swagger': '^11.4.7',
    'better-auth': '^1.7.2',
    'class-transformer': '^0.5.1',
    'class-validator': '^0.15.1',
    dotenv: '^17.4.2',
    'drizzle-orm': '^0.45.2',
    pg: '^8.23.0',
    'reflect-metadata': '^0.2.2',
    rxjs: '^7.8.2',
    zod: '^4.5.4',
  };
  const devDependencies = { 'drizzle-kit': '^0.31.10', tsx: '^4.23.13' };
  tree.write(
    'package.json',
    JSON.stringify({
      name: 'root',
      workspaces: ['libs/*'],
      dependencies,
      devDependencies,
    }),
  );
  tree.write('eslint.config.mjs', 'export default [];\n');
  tree.write('docs/capabilities.md', '# Capabilities\n');
  return tree;
}

describe('product preflight', () => {
  it.each([
    { name: '../escape', webPort: 4500, apiPort: 4501 },
    { name: 'okay', webPort: 4500, apiPort: 4500 },
    { name: 'okay', webPort: 1, apiPort: 4501 },
  ])('refuses invalid options without mutations: %o', async (options) => {
    const tree = createTreeWithEmptyWorkspace();
    const before = tree.listChanges();
    await expect(product(tree, options)).rejects.toThrow();
    expect(tree.listChanges()).toEqual(before);
  });
  it('refuses occupied product directories without mutations', async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write('apps/existing-web/AGENTS.md', 'accepted work');
    const before = tree.listChanges();
    await expect(
      product(tree, { name: 'existing', webPort: 4500, apiPort: 4501 }),
    ).rejects.toThrow('already exists');
    expect(tree.listChanges()).toEqual(before);
  });
  it('refuses a missing capability index without mutations', async () => {
    const tree = createTreeWithEmptyWorkspace();
    const before = tree.listChanges();
    await expect(
      product(tree, { name: 'orphan', webPort: 4500, apiPort: 4501 }),
    ).rejects.toThrow('capability index');
    expect(tree.listChanges()).toEqual(before);
  });
});

describe('single supported stack', () => {
  it('accepts only name and ports; Nx schema validation refuses other options', () => {
    expect(Object.keys(schema.properties).sort()).toEqual([
      'apiPort',
      'name',
      'webPort',
    ]);
    expect(schema.additionalProperties).toBe(false);
  });

  // One full in-memory composition is shared by these read-only assertions.
  let tree: Tree;
  beforeAll(async () => {
    tree = seedWorkspace();
    await product(tree, { name: 'authed', webPort: 4700, apiPort: 4701 });
  }, COMPOSITION_TIMEOUT);

  it('declares the stack runtime dependencies at workspace versions', () => {
    const root = JSON.parse(tree.read('package.json', 'utf8')!);
    const apiPackage = JSON.parse(
      tree.read('apps/authed-api/package.json', 'utf8')!,
    );
    const expected = [
      '@nestjs/common',
      '@nestjs/core',
      '@nestjs/platform-express',
      '@nestjs/swagger',
      'better-auth',
      'class-transformer',
      'class-validator',
      'dotenv',
      'drizzle-orm',
      'pg',
      'reflect-metadata',
      'rxjs',
      'zod',
    ];
    expect(apiPackage.dependencies).toEqual(
      Object.fromEntries(
        expected.map((name) => [name, root.dependencies[name]]),
      ),
    );
    expect(apiPackage.devDependencies).toEqual({
      'drizzle-kit': root.devDependencies['drizzle-kit'],
      tsx: root.devDependencies.tsx,
    });
  });

  it('composes PostgreSQL persistence and shared Better Auth identity', () => {
    const main = tree.read('apps/authed-api/src/main.ts', 'utf8')!;
    expect(main).toContain("all('/api/auth/*splat', identityHandler(env))");
    expect(main).toContain('addCookieAuth()');
    const apiBarrel = tree.read('libs/authed/api/src/index.ts', 'utf8')!;
    expect(apiBarrel).toContain('ProfileController');
    expect(apiBarrel).toContain('ProductApiModule');
    expect(
      tree.read('libs/authed/api/src/infrastructure/database.ts', 'utf8'),
    ).toContain("from 'pg'");
    expect(
      tree.read('libs/authed/frontend/data-access/src/index.ts', 'utf8'),
    ).toContain("api.GET('/api/profile')");
  });

  it('starts with an anonymous Hello world page and no shell, gate or appearance', () => {
    const feature = tree.read('libs/authed/frontend/feature/src/product-feature.tsx', 'utf8')!;
    expect(feature).toContain('<h1');
    expect(feature).toContain('Hello world');
    for (const absent of ['AccountGate(', '<AccountGate', 'appearance', 'AppFrame', '<nav', '<header', 'react-router'])
      expect(feature).not.toContain(absent);
    expect(tree.read('apps/authed-web/vite.config.mts', 'utf8')).not.toContain('appearance');
    const main = tree.read('apps/authed-web/src/main.tsx', 'utf8')!;
    expect(main).toContain('QueryClientProvider');
    expect(main).not.toContain('BrowserRouter');
    expect(tree.read('apps/authed-web/index.html', 'utf8')).toContain('<title>Authed</title>');
    expect(tree.exists('libs/authed/frontend/feature/src/styles')).toBe(false);
  });

  it('emits the profile rename-isolation check with the data access', () => {
    const spec = tree.read('libs/authed/frontend/data-access/src/rename-isolation.spec.ts', 'utf8')!;
    expect(spec).toContain('libs/authed/frontend/api-client/src/schema.d.ts');
    expect(spec).toContain('toProfile');
  });

  it('styles its own feature and the shared account controls, not another product', () => {
    const styles = tree.read('apps/authed-web/src/styles.css', 'utf8')!;
    const sources = [...styles.matchAll(/@source '([^']+)'/g)].map((m) => m[1]);
    expect(sources).toEqual([
      '../../../libs/authed/frontend/feature/src',
      '../../../libs/shared/account/src',
    ]);
  });

  it('owns a token theme on shared UI with raw colors only in its primitives', () => {
    const styles = tree.read('apps/authed-web/src/styles.css', 'utf8')!;
    expect(styles).toContain("@import '../../../libs/shared/ui/src/styles.css';");
    expect(styles).not.toContain('appearance');
    for (const role of ['--background:', '--foreground:', '--primary:', '--control-height:'])
      expect(styles).toContain(role);
    expect(styles).toContain('prefers-color-scheme: dark');
    for (const line of styles.split('\n').filter((l) => /#[0-9a-f]{3,8}\b/i.test(l)))
      expect(line.trim()).toMatch(/^--authed-[\w-]+:/);
  });

  it('organizes frontend and backend ownership with one type tag per project', () => {
    const tags = (project: string) =>
      JSON.parse(tree.read(`${project}/project.json`, 'utf8')!).tags;
    expect(tags('libs/authed/frontend/feature')).toContain('type:feature');
    expect(tags('libs/authed/frontend/data-access')).toContain('type:data-access');
    expect(tags('libs/authed/frontend/api-client')).toContain('type:api-client');
    expect(tags('libs/authed/api')).toContain('type:api');
    for (const layer of ['transport', 'infrastructure', 'composition'])
      expect(tree.children(`libs/authed/api/src/${layer}`).length).toBeGreaterThan(0);
    // No empty application/domain layers or UI projects are scaffolded.
    expect(tree.exists('libs/authed/api/src/application')).toBe(false);
    expect(tree.exists('libs/authed/api/src/domain')).toBe(false);
    expect(tree.exists('libs/authed/frontend/ui')).toBe(false);
    const contract = tree.read('libs/authed/frontend/data-access/src/index.ts', 'utf8')!;
    expect(contract).toMatch(/export function useProfile\(\): UseQueryResult<Profile>/);
  });

  it('emits the referenced environment example without identity secrets', () => {
    const env = tree.read('apps/authed-api/.env.example', 'utf8')!;
    expect(env).toContain('DATABASE_URL=postgresql://authed:local-authed-only@127.0.0.1:5440/authed');
    expect(env).toContain('PRODUCT_ID=authed');
    expect(env).toContain('WEB_ORIGIN=http://127.0.0.1:4700');
    expect(env).toContain('PORT=4701');
    expect(env).toContain('IDENTITY_URL=http://127.0.0.1:4441');
    expect(env).not.toMatch(/BETTER_AUTH|identity:/);
  });

  it('emits an empty schema, Drizzle configuration and migration targets without tables', () => {
    const schema = tree.read('libs/authed/api/src/infrastructure/schema.ts', 'utf8')!;
    expect(schema).not.toMatch(/pgTable\(/);
    const config = tree.read('libs/authed/api/drizzle.config.ts', 'utf8')!;
    expect(config).toContain("schema: './libs/authed/api/src/infrastructure/schema.ts'");
    expect(config).toContain("out: './libs/authed/api/migrations'");
    expect(tree.exists('libs/authed/api/migrations')).toBe(false);
    const targets = JSON.parse(tree.read('apps/authed-api/project.json', 'utf8')!).targets;
    expect(targets['db-generate'].options.command).toContain(
      'drizzle-kit generate --config libs/authed/api/drizzle.config.ts',
    );
    expect(targets['db-migrate'].options.command).toContain(
      'tools/migrate.ts libs/authed/api/migrations',
    );
    expect(targets['db-migrate'].options.env.DOTENV_CONFIG_PATH).toBe(
      'apps/authed-api/.env.example',
    );
  });

  it('documents executable local setup through the generated web owner', () => {
    const agents = tree.read('apps/authed-web/AGENTS.md', 'utf8')!;
    for (const step of [
      'CREATE ROLE authed LOGIN',
      'CREATE DATABASE authed OWNER authed',
      'npx nx run authed-api:db-migrate',
      'npx nx run authed-api:db-generate',
      'TRUSTED_ORIGINS',
      'preserving every existing origin',
      'http://127.0.0.1:4700',
      'npm run identity:access -- grant',
      'DOTENV_CONFIG_PATH=apps/authed-api/.env.example',
      'npm run lint',
    ])
      expect(agents).toContain(step);
  });

  it('routes API contributors to the product and library owners with executable checks', () => {
    const agents = tree.read('apps/authed-api/AGENTS.md', 'utf8')!;
    expect(agents).toContain('../authed-web/AGENTS.md');
    expect(agents).toContain('../../libs/authed/api/AGENTS.md');
    expect(agents).toContain('npx nx run authed-api:api-generate');
    expect(agents).toContain('npm run verify');
  });

  it('emits only the web app, API and product libraries', () => {
    const roots = new Set(
      tree
        .listChanges()
        .map((change) => change.path)
        .filter((path) => /^(apps|libs)\//.test(path))
        .map((path) => path.split('/').slice(0, 2).join('/')),
    );
    expect([...roots].sort()).toEqual([
      'apps/authed-api',
      'apps/authed-web',
      'libs/authed',
    ]);
    expect(
      tree.listChanges().filter((change) => change.content?.includes('<%')),
    ).toEqual([]);
    expect(
      tree
        .listChanges()
        .map((change) => change.path)
        .filter((path) => path.startsWith('libs/authed/') && path.endsWith('project.json'))
        .sort(),
    ).toEqual([
      'libs/authed/api/project.json',
      'libs/authed/frontend/api-client/project.json',
      'libs/authed/frontend/data-access/project.json',
      'libs/authed/frontend/feature/project.json',
    ]);
  });
});
