import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import stylelint from 'stylelint';
import { describe, expect, it } from 'vitest';

const plugin = join(process.cwd(), 'tools/eslint-plugin-architecture/stylelint.mjs');

/**
 * Lints CSS through the real Stylelint API with the color-ownership rule.
 * @param {string} code
 * @param {{ primitivePrefix?: string, primitivePrefixFromFile?: boolean }} [options]
 * @param {string} [file]
 */
async function lintCss(code, options, file = 'apps/demo-web/src/fixture.css') {
  const { results } = await stylelint.lint({
    code,
    codeFilename: join(process.cwd(), file),
    config: {
      plugins: [plugin],
      rules: { 'architecture/color-ownership': options ? [true, options] : true },
    },
  });
  const [result] = results;
  expect(result.parseErrors).toEqual([]);
  return result.warnings;
}

describe('architecture/color-ownership (Stylelint)', () => {
  it.each([
    ['hex in a feature rule', '.x { color: #fff; }'],
    ['functional color', '.x { background: rgb(0 0 0 / 0.5); }'],
    ['modern functional color', '.x { box-shadow: 0 0 0 1px oklch(0.5 0.1 20); }'],
    ['named color', '.x { border-color: red; }'],
    ['primitive introduced in feature CSS', '.x { --brand: #fff; }'],
    ['palette utility through @apply', '.x { @apply p-2 text-red-500; }'],
    ['arbitrary color through @apply', '.x { @apply bg-[#234223]; }'],
  ])('refuses %s outside a theme stylesheet', async (_case, code) => {
    const warnings = await lintCss(code);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].rule).toBe('architecture/color-ownership');
    expect(warnings[0].text).toContain('primitive');
    expect(warnings[0].line).toBe(1);
  });

  it('permits token references, keywords, token mixes, assets and Tailwind syntax', async () => {
    const code = [
      "@import 'tailwindcss';",
      "@source '../../../libs/demo/frontend/feature/src';",
      '@theme inline { --color-primary: var(--primary); --breakpoint-narrow: 761px; }',
      '@custom-variant dark (&:is(.dark *));',
      '@utility tab { color: var(--primary); }',
      '@layer base { * { @apply border-border; } }',
      ".x { color: var(--primary); border: 2px solid currentColor; background: color-mix(in srgb, var(--demo-navy) 50%, transparent), url('/assets/red.jpg') center / cover; font-family: 'Aktual', sans-serif; }",
    ].join('\n');
    expect(await lintCss(code)).toEqual([]);
  });

  it('permits product-qualified primitive declarations only in the theme stylesheet', async () => {
    const theme = { primitivePrefix: 'reference' };
    expect(
      await lintCss(":root { --reference-forest: #326647; --reference-white: white; }\n[data-theme='ocean'] { --reference-ocean: rgb(24 92 176); --primary: var(--reference-ocean); }", theme),
    ).toEqual([]);
    for (const code of [':root { --primary: #326647; }', '.btn { background: #fff; }', ':root { --csi-navy: #00274b; }']) {
      const warnings = await lintCss(code, theme);
      expect(warnings.map((warning) => warning.rule)).toEqual(['architecture/color-ownership']);
      expect(warnings[0].text).toContain('--reference-');
    }
  });

  it('names a skin stylesheet\'s primitives after its file', async () => {
    const skin = { primitivePrefixFromFile: true };
    const file = 'libs/demo/src/styles/skins/reef.css';
    expect(await lintCss(':root { --reef-sea: #0b6e8f; --primary: var(--reef-sea); }', skin, file)).toEqual([]);
    const warnings = await lintCss(':root { --glacier-ice: #def; --primary: #0b6e8f; }', skin, file);
    expect(warnings).toHaveLength(2);
    expect(warnings[0].text).toContain('--reef-');
  });

  it.each([
    ['apps/app-web/src/styles.css', 'app'],
    ['libs/shared/ui/src/styles.css', 'shared'],
  ])('permits the conforming theme %s', async (path, primitivePrefix) => {
    expect(await lintCss(readFileSync(join(process.cwd(), path), 'utf8'), { primitivePrefix })).toEqual([]);
  });
});
