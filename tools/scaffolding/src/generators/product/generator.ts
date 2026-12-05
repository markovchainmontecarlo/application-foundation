import { fileURLToPath } from 'node:url';
import {
  generateFiles,
  getProjects,
  updateJson,
  updateProjectConfiguration,
  type Tree,
} from '@nx/devkit';
import {
  applicationGenerator as reactApplication,
  libraryGenerator as reactLibrary,
} from '@nx/react';
import { applicationGenerator as nestApplication } from '@nx/nest';
import { libraryGenerator as jsLibrary } from '@nx/js';

// One supported stack: React/Vite web, NestJS API, product-owned PostgreSQL
// and the shared Better Auth identity service.
export interface ProductOptions {
  name: string;
  webPort: number;
  apiPort: number;
}

export default async function product(tree: Tree, options: ProductOptions) {
  const { name, webPort, apiPort } = options;
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) ||
    ![webPort, apiPort].every(
      (p) => Number.isInteger(p) && p >= 1024 && p <= 65535,
    ) ||
    webPort === apiPort
  )
    throw Error('Supply a kebab-case name and distinct valid web/API ports');
  const projects = getProjects(tree);
  const roots = [`apps/${name}-web`, `apps/${name}-api`, `libs/${name}`];
  if (
    roots.some((root) => tree.children(root).length) ||
    [...projects.keys()].some((p) => p === name || p.startsWith(name + '-'))
  )
    throw Error('Product destination already exists');
  if (!tree.exists('docs/capabilities.md'))
    throw Error('Expected Application Foundation capability index is missing');
  // Inspect known native Vite configs and explicit generated environment examples for port collisions.
  for (const project of projects.values()) {
    for (const file of ['vite.config.mts', 'vite.config.ts', '.env.example']) {
      const text = tree.read(`${project.root}/${file}`)?.toString() ?? '';
      if (
        [webPort, apiPort].some((port) =>
          new RegExp(`(?:port\\s*:\\s*|PORT=|127\\.0\\.0\\.1:)${port}\\b`).test(
            text,
          ),
        )
      )
        throw Error(
          'A requested port is already configured in another product',
        );
    }
  }
  await reactApplication(tree, {
    directory: `apps/${name}-web`,
    name: `${name}-web`,
    style: 'css',
    bundler: 'vite',
    minimal: true,
    routing: false,
    unitTestRunner: 'none',
    e2eTestRunner: 'none',
    linter: 'eslint',
    useProjectJson: true,
    skipPackageJson: true,
    skipFormat: true,
    port: webPort,
    tags: `scope:${name},platform:frontend,type:app`,
  });
  await nestApplication(tree, {
    directory: `apps/${name}-api`,
    name: `${name}-api`,
    unitTestRunner: 'none',
    e2eTestRunner: 'none',
    linter: 'eslint',
    useProjectJson: true,
    skipPackageJson: true,
    skipFormat: true,
    tags: `scope:${name},platform:backend,type:app`,
  });
  // Frontend layers live under libs/<name>/frontend; backend layers are directories
  // inside the single libs/<name>/api project.
  await reactLibrary(tree, {
    directory: `libs/${name}/frontend/feature`,
    name: `${name}-feature`,
    importPath: `@application-foundation/${name}-feature`,
    style: 'css',
    component: false,
    bundler: 'none',
    unitTestRunner: 'none',
    linter: 'eslint',
    useProjectJson: true,
    skipFormat: true,
    tags: `scope:${name},platform:frontend,type:feature`,
  });
  // Scope, platform and layer tags are the architecture lint policy input
  // (tools/eslint-plugin-architecture); no separate constraint list is edited.
  for (const [module, platform] of [
    ['api', 'backend'],
    ['api-client', 'frontend'],
    ['data-access', 'frontend'],
  ] as const) {
    await jsLibrary(tree, {
      directory: `libs/${name}/${module === 'api' ? 'api' : `frontend/${module}`}`,
      name: `${name}-${module === 'api' ? 'feature-api' : module}`,
      importPath: `@application-foundation/${name}-${module === 'api' ? 'feature-api' : module}`,
      bundler: 'none',
      unitTestRunner: 'none',
      linter: 'eslint',
      useProjectJson: true,
      skipFormat: true,
      skipPackageJson: true,
      tags: `scope:${name},platform:${platform},type:${module}`,
    });
  }
  for (const file of tree.children(`apps/${name}-web/src/app`))
    tree.delete(`apps/${name}-web/src/app/${file}`);
  for (const file of ['app.controller.ts', 'app.service.ts'])
    tree.delete(`apps/${name}-api/src/app/${file}`);
  // Native library generators add placeholder sources; the templates below own them.
  for (const library of ['api', 'frontend/api-client', 'frontend/data-access', 'frontend/feature'])
    tree.delete(`libs/${name}/${library}/src/lib`);
  const rootPackage = JSON.parse(tree.read('package.json')!.toString());
  // Runtime dependencies the generated API imports and the tools its migration
  // targets run, at the workspace's versions.
  const toolDependencies = ['drizzle-kit', 'tsx'];
  const runtimeDependencies = [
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
  tree.write(
    `apps/${name}-api/package.json`,
    JSON.stringify(
      {
        name: `@application-foundation/${name}-api-app`,
        version: '0.0.0',
        private: true,
        dependencies: Object.fromEntries(
          runtimeDependencies.map((dependency) => [
            dependency,
            rootPackage.dependencies[dependency],
          ]),
        ),
        devDependencies: Object.fromEntries(
          toolDependencies.map((dependency) => [
            dependency,
            rootPackage.devDependencies[dependency],
          ]),
        ),
      },
      null,
      2,
    ) + '\n',
  );
  const title = name
    .split('-')
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(' ');
  generateFiles(tree, fileURLToPath(new URL('./files', import.meta.url)), '.', {
    ...options,
    title,
    // PostgreSQL role and database identifier for the product's own business database.
    database: name.replaceAll('-', '_'),
    tmpl: '',
  });
  for (const kind of ['web', 'api']) {
    const key = `${name}-${kind}`;
    const project = getProjects(tree).get(key)!;
    project.targets ??= {};
    project.targets.typecheck = {
      command: `tsc --noEmit -p apps/${key}/tsconfig.app.json`,
      dependsOn: [{ target: 'api-generate', projects: [`${name}-api`] }],
    };
    if (kind === 'api') {
      const client = `libs/${name}/frontend/api-client`;
      project.targets['api-generate'] = {
        command: `tsx --tsconfig tsconfig.base.json apps/${name}-api/openapi.ts && openapi-typescript ${client}/generated/openapi.json -o ${client}/src/schema.d.ts`,
      };
      // Explicit operator commands against the configured product database; nothing
      // migrates on startup. The environment example is the default configuration.
      const env = { DOTENV_CONFIG_PATH: `apps/${name}-api/.env.example` };
      project.targets['db-generate'] = {
        executor: 'nx:run-commands',
        cache: false,
        options: { command: `drizzle-kit generate --config libs/${name}/api/drizzle.config.ts`, env },
      };
      project.targets['db-migrate'] = {
        executor: 'nx:run-commands',
        cache: false,
        options: {
          command: `tsx --tsconfig tsconfig.base.json tools/migrate.ts libs/${name}/api/migrations`,
          env,
        },
      };
    }
    if (kind === 'web') {
      project.implicitDependencies = [
        ...(project.implicitDependencies ?? []),
        'seo',
      ];
      project.targets.seo = {
        dependsOn: ['build'],
        cache: false,
        command: `tsx tools/seo/src/cli.ts --config apps/${name}-web/seo.json --output artifacts/seo/${name}-web`,
      };
      project.targets.build = {
        ...project.targets.build,
        dependsOn: [{ target: 'api-generate', projects: [`${name}-api`] }],
      };
    }
    updateProjectConfiguration(tree, key, project);
  }
  tree.write(
    'docs/capabilities.md',
    tree.read('docs/capabilities.md')!.toString() +
      `\n- [${title} scaffold](../apps/${name}-web/AGENTS.md): generated foundation; product workflow remains to be defined.\n`,
  );
  updateJson(tree, 'package.json', (pkg) => {
    if (!pkg.workspaces.includes(`libs/${name}/*`))
      pkg.workspaces.push(`libs/${name}/*`);
    return pkg;
  });
  // No install callback: this generator reuses the workspace's installed versions.
}
