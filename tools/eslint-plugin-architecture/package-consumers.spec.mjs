import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';

// Real npm installation is intentionally separate from source-only rule fixtures.
it('installs the tarball in independent non-Nx and Nx consumers', () => {
  // Outside the workspace so undeclared dependencies cannot resolve from its node_modules.
  const root = mkdtempSync(join(tmpdir(), 'architecture-consumers-'));
  const run = (cwd, command, args) =>
    execFileSync(
      command === 'npm' && process.env.npm_execpath
        ? process.execPath
        : command,
      command === 'npm' && process.env.npm_execpath
        ? [process.env.npm_execpath, ...args]
        : args,
      {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          NX_DAEMON: 'false',
          NX_SKIP_NATIVE_FILE_CACHE: 'true',
        },
        stdio: 'pipe',
      },
    );
  const put = (cwd, file, value) => {
    mkdirSync(join(cwd, file, '..'), { recursive: true });
    writeFileSync(join(cwd, file), value);
  };
  try {
    const npmVersion = run(root, 'npm', ['--version']).trim();
    console.log(`Consumer npm: ${npmVersion}`);
    expect(npmVersion.split('.')[0]).toBe('12');
    const packed = JSON.parse(
      run(root, 'npm', [
        'pack',
        resolve('tools/eslint-plugin-architecture'),
        '--json',
      ]),
    );
    const archive = packed['@application-foundation/eslint-plugin-architecture'];
    expect(archive.files.map((f) => f.path)).not.toContain('rules.spec.mjs');
    const tarball = join(root, archive.filename);
    for (const nx of [false, true]) {
      const cwd = join(root, nx ? 'nx' : 'portable');
      mkdirSync(cwd);
      put(
        cwd,
        'package.json',
        JSON.stringify({
          private: true,
          type: 'module',
          scripts: nx
            ? { lint: 'eslint .', typecheck: 'tsc --noEmit' }
            : { lint: "eslint . && stylelint '**/*.css'", typecheck: 'tsc --noEmit' },
        }),
      );
      run(cwd, 'npm', [
        'install',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        tarball,
        'eslint@9.39.5',
        'typescript-eslint@8.69.0',
        'typescript@5.9.3',
        ...(nx
          ? ['nx@23.2.0', '@nx/devkit@23.2.0', '@nx/eslint-plugin@23.2.0']
          : ['stylelint@17.16.0']),
      ]);
      put(
        cwd,
        'tsconfig.json',
        JSON.stringify({
          compilerOptions: {
            target: 'ES2022',
            module: 'NodeNext',
            moduleResolution: 'NodeNext',
            strict: true,
            skipLibCheck: true,
          },
          include: ['libs/**/*.ts'],
        }),
      );
      put(cwd, 'libs/a/src/index.ts', 'export const value = 1;\n');
      if (!nx) {
        expect(existsSync(join(cwd, 'node_modules/@nx/devkit'))).toBe(false);
        run(cwd, 'node', [
          '--input-type=module',
          '-e',
          `
          import { createRequire } from 'node:module';
          import { strict as assert } from 'node:assert';
          const consumer = createRequire(process.cwd() + '/package.json');
          const installed = createRequire(consumer.resolve('@application-foundation/eslint-plugin-architecture'));
          assert.throws(() => installed.resolve('@nx/devkit'), { code: 'MODULE_NOT_FOUND' });
        `,
        ]);
        put(
          cwd,
          'eslint.config.mjs',
          `import ts from 'typescript-eslint';\nimport { recommendedConfig } from '@application-foundation/eslint-plugin-architecture';\nexport default [{ ignores: ['eslint.config.mjs', 'stylelint.config.mjs'] }, { files: ['**/*.ts','**/*.tsx'], languageOptions: { parser: ts.parser } }, ...recommendedConfig({ presentationFiles: ['**/*.tsx'], styledFiles: ['**/*.tsx'], domainFiles: ['libs/**/*.ts'], backendSourceRoots: ['server'] })];\n`,
        );
        put(
          cwd,
          'stylelint.config.mjs',
          `export default { plugins: ['@application-foundation/eslint-plugin-architecture/stylelint'], rules: { 'architecture/color-ownership': true }, overrides: [{ files: ['theme.css'], rules: { 'architecture/color-ownership': [true, { primitivePrefix: 'demo' }] } }] };\n`,
        );
        put(cwd, 'theme.css', ':root { --demo-forest: #326647; --primary: var(--demo-forest); }\n');
        put(cwd, 'server/infrastructure/store.ts', 'export const store = { list: async (): Promise<string[]> => [] };\n');
        put(cwd, 'server/application/list.ts', 'export type Reader = () => Promise<string[]>;\nexport const list = (read: Reader) => read();\n');
        put(cwd, 'server/composition/wire.ts', "import { store } from '../infrastructure/store';\nimport { list } from '../application/list';\nexport const wired = () => list(store.list);\n");
      } else {
        put(cwd, 'nx.json', '{}');
        put(
          cwd,
          'tsconfig.base.json',
          JSON.stringify({
            compilerOptions: {
              paths: { '@fixture/b': ['libs/b/src/index.ts'] },
            },
          }),
        );
        for (const scope of ['a', 'b']) {
          put(
            cwd,
            `libs/${scope}/project.json`,
            JSON.stringify({
              name: scope,
              root: `libs/${scope}`,
              sourceRoot: `libs/${scope}/src`,
              projectType: 'library',
              tags: [`scope:${scope}`, 'platform:neutral', 'type:domain'],
            }),
          );
          put(cwd, `libs/${scope}/src/index.ts`, 'export const value = 1;\n');
        }
        put(
          cwd,
          'eslint.config.mjs',
          `import nx from '@nx/eslint-plugin';\nimport ts from 'typescript-eslint';\nimport { architectureConfig } from '@application-foundation/eslint-plugin-architecture/nx';\nexport default [{ ignores: ['eslint.config.mjs'] }, ...nx.configs['flat/base'], { files: ['**/*.ts'], languageOptions: { parser: ts.parser } }, ...architectureConfig()];\n`,
        );
        run(cwd, 'node', [
          '--input-type=module',
          '-e',
          "import devkit from '@nx/devkit'; await devkit.createProjectGraphAsync({exitOnError:false});",
        ]);
      }
      run(cwd, 'npm', ['run', 'lint']);
      run(cwd, 'npm', ['run', 'typecheck']);
      if (!nx) {
        put(
          cwd,
          'view.tsx',
          "import { client } from '@application-foundation/api-client/demo'; export const View = () => <p>{String(client)}</p>;\n",
        );
        let messages;
        try {
          run(cwd, 'node', [
            'node_modules/eslint/bin/eslint.js',
            'view.tsx',
            '--format',
            'json',
          ]);
        } catch (error) {
          messages = JSON.parse(error.stdout)[0].messages;
        }
        expect(messages).toEqual([
          expect.objectContaining({
            ruleId: 'architecture/no-transport-in-presentation',
            line: 1,
            column: 24,
            message: expect.stringContaining('data-access'),
          }),
        ]);
        put(
          cwd,
          'view.tsx',
          "import { useItems } from './data-access'; export const View = () => <p>{String(useItems)}</p>;\n",
        );
        run(cwd, 'npm', ['run', 'lint']);
        /** @param {string} file @param {string} content @param {string[]} command */
        const failing = (file, content, command) => {
          put(cwd, file, content);
          try {
            run(cwd, 'node', command);
          } catch (error) {
            return error;
          } finally {
            rmSync(join(cwd, file));
          }
          throw Error(`${file} was accepted`);
        };
        const eslintJson = (file, content) =>
          JSON.parse(failing(file, content, ['node_modules/eslint/bin/eslint.js', file, '--format', 'json']).stdout)[0].messages;
        expect(
          eslintJson('server/application/bypass.ts', "import { store } from '../infrastructure/store';\nexport const x = store;\n"),
        ).toEqual([expect.objectContaining({ ruleId: 'import/no-restricted-paths', line: 1 })]);
        expect(
          eslintJson('server/transport/db.ts', "import { Pool } from 'pg';\nexport const x = Pool;\n"),
        ).toEqual([expect.objectContaining({ ruleId: 'architecture/backend-layers', line: 1, message: expect.stringContaining('infrastructure') })]);
        expect(eslintJson('color.tsx', 'export const C = () => <p className="text-red-500">x</p>;\n')).toEqual([
          expect.objectContaining({ ruleId: 'architecture/no-raw-color', line: 1 }),
        ]);
        // Stylelint 17 writes the report for a failing run to stderr.
        const css = JSON.parse(
          failing('feature.css', '.x { color: #234223; }\n', ['node_modules/stylelint/bin/stylelint.mjs', 'feature.css', '--formatter', 'json']).stderr,
        );
        expect(css[0].warnings).toEqual([
          expect.objectContaining({ rule: 'architecture/color-ownership', line: 1, column: 13 }),
        ]);
      }
      const violation = nx
        ? "import { value } from '@fixture/b'; export const other = value;\n"
        : "import { value } from 'axios'; export const other = value;\n";
      put(cwd, 'libs/a/src/violation.ts', violation);
      let failure;
      try {
        run(cwd, 'node', [
          'node_modules/eslint/bin/eslint.js',
          'libs/a/src/violation.ts',
          '--format',
          'json',
        ]);
      } catch (error) {
        failure = JSON.parse(error.stdout);
      }
      const ruleId = nx
        ? '@nx/enforce-module-boundaries'
        : 'architecture/pure-domain';
      expect(failure?.[0].messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ruleId, line: 1, severity: 2 }),
        ]),
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 600_000);
