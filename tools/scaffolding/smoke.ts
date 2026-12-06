import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  cpSync,
  symlinkSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { builtinModules } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname, delimiter } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { connectedJourney } from './journey';
import { connectedLifecycle } from './lifecycle';
const root = process.cwd(),
  directory = mkdtempSync(join(tmpdir(), 'scaffolding-generator-'));
const env: NodeJS.ProcessEnv = { ...process.env, NX_DAEMON: 'false', NX_SKIP_NX_CACHE: 'true' };
const nxCli = join(
  root,
  'node_modules/nx',
  JSON.parse(readFileSync(join(root, 'node_modules/nx/package.json'), 'utf8'))
    .bin.nx,
);
function run(args: string[]) {
  execFileSync(process.execPath, [nxCli, ...args], {
    cwd: directory,
    env,
    stdio: 'inherit',
    timeout: 180000,
  });
}
const nxOutput = (args: string[]) =>
  execFileSync(
    process.execPath,
    [nxCli, ...args],
    { cwd: directory, env, encoding: 'utf8', timeout: 180000 },
  );
/** Runs a root package.json script exactly as written, as `npm run` would. */
function rootScript(name: string) {
  const script = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).scripts[name];
  const result = spawnSync('/bin/sh', ['-c', script], {
    cwd: directory,
    env: { ...env, PATH: [join(directory, 'node_modules/.bin'), env.PATH].join(delimiter) },
    encoding: 'utf8',
    timeout: 600000,
  });
  return { ok: result.status === 0, output: stripVTControlCharacters(`${result.stdout}${result.stderr}`) };
}
/** Checks every relative Markdown link in the generated routing files resolves. */
function checkLinks(documents: string[]) {
  for (const document of documents) {
    const text = readFileSync(join(directory, document), 'utf8');
    if (text.includes('<%')) throw Error('Unexpanded template: ' + document);
    for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (target && !target.includes('://') && !existsSync(join(directory, dirname(document), target)))
        throw Error(`Broken generated link in ${document}: ${target}`);
    }
  }
}
async function main() {
try {
  const files = execFileSync(
    'git',
    ['ls-files', '--cached', '--others', '--exclude-standard', '-z'],
    { cwd: root },
  )
    .toString()
    .split('\0')
    .filter(Boolean);
  const deleted = new Set(
    execFileSync('git', ['ls-files', '--deleted', '-z'], { cwd: root })
      .toString()
      .split('\0'),
  );
  for (const file of files) {
    if (deleted.has(file) || !existsSync(join(root, file))) continue;
    mkdirSync(dirname(join(directory, file)), { recursive: true });
    cpSync(join(root, file), join(directory, file), {
      recursive: true,
      verbatimSymlinks: true,
    });
  }
  symlinkSync(
    join(root, 'node_modules'),
    join(directory, 'node_modules'),
    'dir',
  );
  const ui = process.argv.includes('--ui');
  if (ui) {
    run([
      'generate',
      '@application-foundation/scaffolding:product-ui',
      '--name=smoke-ui',
      '--port=4592',
      '--interactive=false',
    ]);
    run([
      'run-many',
      '-t',
      'build,typecheck,lint,seo,test-ui',
      '-p',
      'smoke-ui',
    ]);
    run(['lint', 'smoke-ui-feature']);
    const lint = rootScript('lint');
    if (!lint.ok) throw Error(`Root lint (including stylesheets) failed for the generated preview:\n${lint.output}`);
    for (const doc of ['AGENTS.md']) {
      const text = readFileSync(
        join(directory, 'apps/smoke-ui', doc),
        'utf8',
      );
      for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
        const target = match[1].split('#')[0];
        if (
          target &&
          !target.includes('://') &&
          !existsSync(join(directory, 'apps/smoke-ui', target))
        )
          throw Error('Broken link: ' + target);
      }
    }
    console.log('Disposable UI scaffold verified.');
  } else if (process.argv.includes('--journey')) {
    await connectedJourney({ directory, env, nxCli });
  } else if (process.argv.includes('--lifecycle')) {
    await connectedLifecycle({ directory, env });
  } else {
    run([
      'generate',
      '@application-foundation/scaffolding:product',
      '--name=smoke-product',
      '--webPort=4590',
      '--apiPort=4591',
      '--interactive=false',
    ]);
    // Add a controller and dependency only to application composition. Contract generation
    // must discover both without editing its script or the public barrel.
    const apiRoot = 'libs/smoke-product/api/src';
    writeFileSync(join(directory, apiRoot, 'transport/composition-probe.controller.ts'), `import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
@Controller('composition-probe')
export class CompositionProbeController {
constructor(@Inject('COMPOSITION_PROBE') private readonly value: string) {}
@Get() @ApiOkResponse({ type: String }) get(): string { return this.value; }
}
`);
    const modulePath = join(directory, apiRoot, 'composition/product-api.module.ts');
    writeFileSync(modulePath, readFileSync(modulePath, 'utf8')
      .replace("import { Module }", "import { CompositionProbeController } from '../transport/composition-probe.controller';\nimport { Module }")
      .replace('controllers: [', 'controllers: [CompositionProbeController, ')
      .replace('providers: [', "providers: [{ provide: 'COMPOSITION_PROBE', useValue: 'ok' }, "));
    run(['run', 'smoke-product-api:api-generate']);
    const contract = JSON.parse(readFileSync(join(directory, 'libs/smoke-product/frontend/api-client/generated/openapi.json'), 'utf8'));
    if (!contract.paths['/api/composition-probe']) throw Error('Contract omits composition-only endpoint');
    if (!readFileSync(join(directory, 'libs/smoke-product/frontend/api-client/src/schema.d.ts'), 'utf8').includes('/api/composition-probe'))
      throw Error('Client types omit composition-only endpoint');
    // Native discovery: root verification selects generated targets without a product list.
    for (const [target, projects] of [
      ['build', ['smoke-product-web', 'smoke-product-api']],
      ['typecheck', ['smoke-product-web', 'smoke-product-api']],
      ['api-generate', ['smoke-product-api']],
      ['lint', ['smoke-product-web', 'smoke-product-api', 'smoke-product-feature', 'smoke-product-data-access', 'smoke-product-api-client', 'smoke-product-feature-api']],
    ] as const) {
      const found: string[] = JSON.parse(nxOutput(['show', 'projects', '--with-target', target, '--json']));
      for (const project of projects)
        if (!found.includes(project)) throw Error(`${project} lacks a discoverable ${target} target`);
    }
    // Every generated project, including the libraries the architecture rules govern.
    run(['run-many', '-t', 'build,typecheck,lint', '--projects=tag:scope:smoke-product']);
    run(['run', 'smoke-product-web:seo']);
    run(['run', 'smoke-product-api:prune']);
    // The packaged API resolves every external its bundle requires from its own pruned lock.
    const dist = join(directory, 'dist/apps/smoke-product-api');
    const pruned = JSON.parse(readFileSync(join(dist, 'package-lock.json'), 'utf8')).packages;
    const externals = new Set(
      [...readFileSync(join(dist, 'main.js'), 'utf8').matchAll(/require\("([^".][^"]*)"\)/g)]
        .map(([, specifier]) => specifier)
        .filter((specifier) => !specifier.startsWith('node:') && !builtinModules.includes(specifier))
        .map((specifier) => specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/')),
    );
    for (const required of ['pg', 'drizzle-orm', 'better-auth'])
      if (!externals.has(required)) throw Error(`Packaged API bundle does not load ${required}`);
    const unresolved = [...externals].filter((name) => !pruned[`node_modules/${name}`]);
    if (unresolved.length) throw Error(`Pruned API lock lacks ${unresolved.join(', ')}`);
    const noMigrations = nxOutput(['run', 'smoke-product-api:db-migrate']);
    if (!noMigrations.includes('No migrations yet'))
      throw Error('db-migrate did not report the empty migration state');
    checkLinks([
      'apps/smoke-product-web/AGENTS.md',
      'apps/smoke-product-api/AGENTS.md',
      'libs/smoke-product/api/AGENTS.md',
      'libs/smoke-product/frontend/feature/AGENTS.md',
      'libs/smoke-product/frontend/data-access/AGENTS.md',
      'libs/smoke-product/frontend/api-client/AGENTS.md',
    ]);
    const project = JSON.parse(
      readFileSync(
        join(directory, 'apps/smoke-product-web/project.json'),
        'utf8',
      ),
    );
    if (!project.tags.includes('scope:smoke-product'))
      throw Error('Missing product scope');
    // Normal verification must fail on errors introduced into a new product.
    const feature = join(directory, 'libs/smoke-product/frontend/feature/src/product-feature.tsx');
    const theme = join(directory, 'apps/smoke-product-web/src/styles.css');
    const originals = [feature, theme].map((file) => readFileSync(file, 'utf8'));
    const seeds = {
      'libs/smoke-product/frontend/feature/src/seeded.tsx':
        "import { readSeed } from './seeded-runtime';\nexport const Seeded = () => <p className=\"text-red-500\" onClick={() => void fetch('/api/x')}>{String(readSeed)}</p>;\n",
      'libs/smoke-product/frontend/feature/src/seeded-runtime.ts':
        "import { readFileSync } from 'node:fs';\nexport const readSeed = readFileSync;\n",
      'libs/smoke-product/api/src/seeded-cycle-a.ts': "import { b } from './seeded-cycle-b';\nexport const a = () => b;\n",
      'libs/smoke-product/api/src/seeded-cycle-b.ts': "import { a } from './seeded-cycle-a';\nexport const b = () => a;\n",
      'libs/smoke-product/frontend/data-access/src/seeded.ts':
        "import type { components } from '@application-foundation/api-client/smoke-product';\nexport type Leak = components['schemas']['ProfileDto'];\n",
      'libs/smoke-product/api/src/transport/seeded.ts': "import { Pool } from 'pg';\nexport const leak = Pool;\n",
    };
    for (const [file, code] of Object.entries(seeds)) writeFileSync(join(directory, file), code);
    writeFileSync(theme, originals[1] + '.seeded { color: #234223; }\n');
    const lint = rootScript('lint');
    for (const expected of [
      'architecture/no-raw-color',
      'architecture/no-transport-in-presentation',
      'architecture/ui-owned-contracts',
      'architecture/backend-layers',
      // File-graph checks cover the generated projects through Nx metadata alone.
      'browser-no-server-runtime: libs/smoke-product/frontend/feature/src/seeded.tsx',
      'no-runtime-cycles: libs/smoke-product/api/src/seeded-cycle-',
    ])
      if (lint.ok || !lint.output.includes(expected))
        throw Error(`Root lint did not report ${expected} in the generated product:\n${lint.output}`);
    console.log('Root lint rejected the seeded generated-product violations: raw color, network call, exported transport type, transport persistence, browser reach to node:fs, runtime cycle.');
    for (const file of Object.keys(seeds)) rmSync(join(directory, file));
    const css = rootScript('lint');
    if (css.ok || !css.output.includes('architecture/color-ownership') || !css.output.includes('apps/smoke-product-web/src/styles.css'))
      throw Error(`Root lint did not report the generated theme color:\n${css.output}`);
    console.log('Root lint rejected the seeded generated theme color.');
    writeFileSync(theme, originals[1]);
    writeFileSync(feature, originals[0] + "export const seededTypeError: number = 'not a number';\n");
    const typecheck = rootScript('typecheck');
    if (typecheck.ok || !typecheck.output.includes('product-feature.tsx'))
      throw Error(`Root typecheck did not report the generated type error:\n${typecheck.output}`);
    console.log('Root typecheck rejected the seeded generated type error.');
    writeFileSync(feature, originals[0]);
    for (const name of ['lint', 'typecheck']) {
      const clean = rootScript(name);
      if (!clean.ok) throw Error(`Root ${name} failed for the clean generated product:\n${clean.output}`);
    }
    console.log(
      'Disposable generated product build, typecheck, lint (all libraries), SEO, prune, migrations no-op, root-verification coverage and routing checks passed.',
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
