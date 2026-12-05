import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Transport-only DTO renames must be absorbed by data-access mapping: feature
// source stays unchanged and compiles against the same UI models. This regression
// renames a generated profile field in an in-memory copy of the generated schema,
// then typechecks the real feature and data-access sources.

const root = resolve(__dirname, '../../../../..');
const schemaPath = join(root, 'libs/app/frontend/api-client/src/schema.d.ts');
const mapperPath = join(root, 'libs/app/frontend/data-access/src/index.ts');
const featureDir = join(root, 'libs/app/frontend/feature/src');
const dataAccessDir = join(root, 'libs/app/frontend/data-access/src');

/** Generated schema after a transport-only rename of `ProfileDto.name`. */
function renamedSchema(): string {
  const schema = readFileSync(schemaPath, 'utf8');
  const renamed = schema.replace(/(ProfileDto: \{[^}]*?)\bname(: )/, '$1displayName$2');
  expect(renamed).not.toBe(schema);
  return renamed;
}

/** The mapping correction a contributor makes after regenerating transport. */
const correctedMapper = () => readFileSync(mapperPath, 'utf8').replace(/\bdto\.name\b/g, 'dto.displayName');

/** Typechecks the feature and data-access entries with file overrides; returns diagnostics per file. */
function typecheck(overrides: Record<string, string>) {
  const { config } = ts.readConfigFile(join(root, 'tsconfig.base.json'), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
  const compilerOptions: ts.CompilerOptions = {
    ...options,
    jsx: ts.JsxEmit.ReactJSX,
    noEmit: true,
    skipLibCheck: true,
    types: [],
  };
  const host = ts.createCompilerHost(compilerOptions);
  const readFile = host.readFile.bind(host);
  host.readFile = (file) => overrides[resolve(file)] ?? readFile(file);
  const getSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (file, language, onError, create) => {
    const text = overrides[resolve(file)];
    return text === undefined
      ? getSourceFile(file, language, onError, create)
      : ts.createSourceFile(file, text, language);
  };
  const program = ts.createProgram(
    [join(featureDir, 'index.ts'), join(dataAccessDir, 'index.ts')],
    compilerOptions,
    host,
  );
  const owned = program
    .getSourceFiles()
    .filter((file) => [featureDir, dataAccessDir].some((dir) => resolve(file.fileName).startsWith(dir)));
  expect(owned.map((file) => resolve(file.fileName))).toContain(mapperPath);
  return owned.flatMap((file) =>
    program.getSemanticDiagnostics(file).map((diagnostic) => ({
      file: resolve(file.fileName),
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
    })),
  );
}

describe('transport-only rename isolation', () => {
  it('compiles the current feature and data access without errors', () => {
    expect(typecheck({})).toEqual([]);
  }, 120_000);

  it('fails only in data-access mapping when the mapping is not corrected', () => {
    const diagnostics = typecheck({ [schemaPath]: renamedSchema() });
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics.filter((diagnostic) => diagnostic.file.startsWith(featureDir))).toEqual([]);
    expect(diagnostics.every((diagnostic) => diagnostic.file === mapperPath)).toBe(true);
  }, 120_000);

  it('compiles the unchanged feature once the mapper is corrected', () => {
    expect(typecheck({ [schemaPath]: renamedSchema(), [mapperPath]: correctedMapper() })).toEqual([]);
  }, 120_000);

  it('produces the same UI model from the renamed DTO through the corrected mapper', () => {
    const source = correctedMapper();
    expect(source).toContain('dto.displayName');
    const { toProfile } = loadMapper(source);
    const original = loadMapper(readFileSync(mapperPath, 'utf8'));
    expect(toProfile({ displayName: 'Ada' })).toEqual(original.toProfile({ name: 'Ada' }));
  });
});

/** Evaluates the module's `toProfile` without its runtime imports, which the mapper does not use. */
function loadMapper(source: string): { toProfile: (dto: Record<string, string>) => unknown } {
  const body = source.replace(/^import[^;]+;$/gm, '');
  const { outputText } = ts.transpileModule(body, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} as Record<string, unknown> };
  new Function('module', 'exports', 'require', outputText)(module, module.exports, () => ({}));
  return module.exports as never;
}
