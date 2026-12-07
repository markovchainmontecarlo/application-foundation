import { fileURLToPath } from 'node:url';
import {
  generateFiles,
  getProjects,
  updateProjectConfiguration,
  type Tree,
} from '@nx/devkit';
import { applicationGenerator, libraryGenerator } from '@nx/react';
export interface ProductUiOptions {
  name: string;
  port: number;
}
export default async function productUi(
  tree: Tree,
  { name, port }: ProductUiOptions,
) {
  if (
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535
  )
    throw Error('Supply a kebab-case name and a valid user port');
  const projects = getProjects(tree);
  if (
    [`apps/${name}`].some(
      (root) => tree.children(root).length,
    ) ||
    [...projects.keys()].some((p) => p === name || p.startsWith(name + '-'))
  )
    throw Error(
      'Product destination already exists; edit its owned source instead',
    );
  if (!tree.exists('docs/capabilities.md'))
    throw Error('Expected Application Foundation capability index is missing');
  for (const project of projects.values()) {
    for (const filename of ['vite.config.mts', 'vite.config.ts']) {
      const config = tree.read(`${project.root}/${filename}`)?.toString() ?? '';
      if (new RegExp(`port\\s*:\\s*${port}\\b`).test(config))
        throw Error('Port already configured in another app');
    }
  }
  // The fixed `@application-foundation/feature/*` pattern resolves the feature
  // library; restore the per-library path entry the native generator adds.
  const paths = tree.read('tsconfig.base.json');
  await applicationGenerator(tree, {
    directory: `apps/${name}/web`,
    name,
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
    port,
    tags: `scope:${name},platform:frontend,type:app`,
  });
  await libraryGenerator(tree, {
    directory: `apps/${name}/libs/frontend/feature`,
    name: `${name}-feature`,
    importPath: `@application-foundation/feature/${name}`,
    style: 'css',
    component: false,
    bundler: 'none',
    unitTestRunner: 'none',
    linter: 'eslint',
    useProjectJson: true,
    skipPackageJson: true,
    skipFormat: true,
    tags: `scope:${name},platform:frontend,type:feature`,
  });
  if (paths) tree.write('tsconfig.base.json', paths);
  for (const file of tree.children(`apps/${name}/web/src/app`))
    tree.delete(`apps/${name}/web/src/app/${file}`);
  const title = name
    .split('-')
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join(' ');
  generateFiles(tree, fileURLToPath(new URL('./files', import.meta.url)), '.', {
    name,
    port,
    title,
    tmpl: '',
  });
  const app = getProjects(tree).get(name)!;
  app.implicitDependencies = [...(app.implicitDependencies ?? []), 'seo'];
  app.targets = {
    ...app.targets,
    typecheck: { command: `tsc --noEmit -p apps/${name}/web/tsconfig.app.json` },
    seo: {
      dependsOn: ['build'],
      cache: false,
      command: `tsx tools/seo/src/cli.ts --config apps/${name}/web/seo.json --output artifacts/seo/${name}`,
    },
    'test-ui': {
      dependsOn: ['build'],
      cache: false,
      command: `playwright test --config apps/${name}/web/playwright.config.ts`,
    },
  };
  updateProjectConfiguration(tree, name, app);
  // The scope tag above is the architecture lint policy input; no constraint list is edited.
  tree.write(
    'docs/capabilities.md',
    tree.read('docs/capabilities.md')!.toString() +
      `\n- [${title} UI preview](../apps/${name}/web/AGENTS.md): editable theme and three screen entry points; business behavior is unimplemented.\n`,
  );
}
