import { execFile } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify, stripVTControlCharacters } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dependencyCruiserConfig } from './dependency-cruiser.mjs';
import { graph } from './fixtures/dependency-graph/.dependency-cruiser.mjs';

/**
 * Seeded file-graph cases run through the installed Dependency Cruiser CLI with the
 * repository derivation applied to a synthetic Nx graph (fixtures/dependency-graph).
 * One cruise covers every case; the exact violation set proves each rejected case
 * fails with its intended rule and each permitted counterpart passes.
 */

const run = promisify(execFile);
const fixtureRoot = fileURLToPath(new URL('./fixtures/dependency-graph/', import.meta.url));
// The package exports only its API entry (src/main/index.mjs); its CLI sits beside it in bin/.
const cli = fileURLToPath(new URL('../../bin/dependency-cruiser.mjs', import.meta.resolve('dependency-cruiser')));
// dist/ is ignored by Git, so the seeded build output is written for the cruise only.
const distOutput = join(fixtureRoot, 'dist/libs/neutral/index.js');
const CRUISE_TIMEOUT = 120_000;

/** @param {string} outputType */
async function cruise(outputType) {
  try {
    const { stdout } = await run(process.execPath, [cli, '--config', '.dependency-cruiser.mjs', '--output-type', outputType, '.'], {
      cwd: fixtureRoot,
      maxBuffer: 64 * 1024 * 1024,
    });
    return { exitCode: 0, stdout };
  } catch (error) {
    const failure = /** @type {{ code: number, stdout: string }} */ (error);
    return { exitCode: failure.code, stdout: failure.stdout };
  }
}

/** @type {import('dependency-cruiser').ICruiseResult} */
let result;
/** @type {{ exitCode: number, stdout: string }} */
let report;

beforeAll(async () => {
  mkdirSync(dirname(distOutput), { recursive: true });
  writeFileSync(distOutput, "export const readSettings = () => '{}';\n");
  result = JSON.parse((await cruise('json')).stdout);
  report = await cruise('err-long');
}, CRUISE_TIMEOUT);

afterAll(() => rmSync(join(fixtureRoot, 'dist'), { recursive: true, force: true }));

/** Installed packages resolve above the fixture root; compare them workspace-relative. */
const fromFixture = (/** @type {string} */ path) => path.replace(/^(\.\.\/)+/, '');

describe('file-graph rules on seeded fixtures', () => {
  it('rejects exactly the seeded violations with their intended rules', () => {
    const violations = result.summary.violations
      .map((violation) => `${violation.rule.name} ${violation.from} -> ${fromFixture(violation.to)}`)
      .sort();
    expect(violations).toEqual(
      [
        // Browser reachability: alias, relative, re-export barrel, literal dynamic import
        // and a server-only package entrypoint.
        'browser-no-server-runtime libs/feature/src/alias-chain.ts -> fs',
        'browser-no-server-runtime libs/feature/src/relative-chain.ts -> fs',
        'browser-no-server-runtime libs/feature/src/barrel-chain.ts -> node_modules/pg/esm/index.mjs',
        'browser-no-server-runtime libs/feature/src/dynamic.ts -> child_process',
        'browser-no-server-runtime libs/feature/src/prefix-only-builtins.ts -> node:sqlite',
        'browser-no-server-runtime libs/feature/src/prefix-only-builtins.ts -> node:test',
        'browser-no-server-runtime libs/feature/src/prefix-only-builtins.ts -> node:test/reporters',
        'browser-no-server-runtime libs/feature/src/internal-builtin.ts -> _http_server',
        'browser-no-server-runtime libs/feature/src/auth-server.ts -> node_modules/better-auth/dist/index.mjs',
        // Build output instead of source.
        'no-build-output-import libs/feature/src/build-output.ts -> libs/neutral/out-tsc/index.js',
        'no-build-output-import libs/feature/src/dist-output.ts -> dist/libs/neutral/index.js',
        // Runtime cycles, including through a barrel and in a project outside apps/libs.
        'no-runtime-cycles libs/neutral/src/cycle-a.ts -> libs/neutral/src/cycle-b.ts',
        'no-runtime-cycles libs/neutral/src/barrel/index.ts -> libs/neutral/src/barrel/item.ts',
        'no-runtime-cycles packages/extra/src/cycle-x.ts -> packages/extra/src/cycle-y.ts',
        // Unresolvable specifier.
        'no-unresolvable-dependency libs/feature/src/unresolved.ts -> @fixture/missing',
      ].sort(),
    );
  });

  it('reports the transitive path of a reachability violation', () => {
    const barrel = result.summary.violations.find((violation) => violation.from === 'libs/feature/src/barrel-chain.ts');
    expect(barrel?.via?.map((step) => step.name)).toEqual([
      'libs/neutral/src/db/index.ts',
      'libs/neutral/src/db/pool.ts',
      expect.stringMatching(/node_modules\/pg\/esm\/index\.mjs$/),
    ]);
  });

  it('resolves every fixture specifier except the seeded unresolved and bundler-owned ones', () => {
    const unresolved = result.modules.filter((module) => module.couldNotResolve).map((module) => module.source);
    expect(unresolved.sort()).toEqual(['./missing.css', './missing.svg?url', '@fixture/missing']);
  });

  it('keeps permitted counterparts out of the violation set', () => {
    const fromModules = new Set(result.summary.violations.map((violation) => violation.from));
    for (const permitted of [
      'apps/web/src/main.tsx', // alias to source and browser better-auth entrypoints
      'apps/web/vite.config.ts', // Node build tooling
      'libs/feature/src/auth-client.ts', // better-auth/react and better-auth/client/plugins
      'libs/feature/src/type-only.ts', // type-only edges to pg and a server barrel
      'libs/feature/src/feature.spec.ts', // tests run in Node
      'libs/neutral/src/domain-crypto.ts', // neutral Node use no browser source reaches
      'libs/neutral/src/type-cycle-a.ts', // cycle closed by `import type`
      'libs/neutral/src/type-cycle-b.ts',
      'libs/neutral/src/source-alias.ts',
      'libs/api/src/infra.ts', // backend Node, pg and better-auth server
      'scripts/cycle-p.ts', // outside every Nx project
      'scripts/cycle-q.ts',
    ]) {
      expect(result.modules.some((module) => module.source === permitted), permitted).toBe(true);
      expect(fromModules.has(permitted), permitted).toBe(false);
    }
  });

  it('fails the CLI with actionable diagnostics', () => {
    // err-long colors and wraps output; compare plain text with whitespace collapsed.
    const text = stripVTControlCharacters(report.stdout).replace(/\s+/g, ' ');
    expect(report.exitCode).not.toBe(0);
    expect(text).toContain('error browser-no-server-runtime: libs/feature/src/barrel-chain.ts');
    expect(text).toContain('use a browser entrypoint');
    expect(text).toContain('Import the project through its @application-foundation/* alias');
    expect(text).toContain('use `import type` when only types cross back');
    expect(text).toContain('add the tsconfig.base.json path alias');
  });
});

describe('configuration derivation', () => {
  it('derives browser roots from platform:frontend tags and participation from every Nx project root', () => {
    const config = dependencyCruiserConfig({ graph });
    const rules = Object.fromEntries((config.forbidden ?? []).map((rule) => [rule.name, rule]));
    expect(rules['browser-no-server-runtime']?.from).toMatchObject({ path: '^(apps/web|libs/feature)/' });
    expect(rules['no-runtime-cycles']?.from).toMatchObject({
      path: '^(apps/web|libs/api|libs/feature|libs/neutral|packages/extra)/',
    });
  });

  it('omits the browser rule when no project is platform:frontend', () => {
    const backendOnly = { nodes: { api: graph.nodes.api } };
    const names = (dependencyCruiserConfig({ graph: backendOnly }).forbidden ?? []).map((rule) => rule.name);
    expect(names).toEqual(['no-runtime-cycles', 'no-build-output-import', 'no-unresolvable-dependency']);
  });

  it('refuses to produce a configuration without the Nx project graph', () => {
    expect(() => dependencyCruiserConfig({ graph: { nodes: {} } })).toThrow(/npm run lint/);
  });
});
