import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { addProjectConfiguration } from '@nx/devkit';
import { describe, it, expect } from 'vitest';
import generate from './generator';
describe('UI preflight', () => {
  it.each([
    { name: '../escape', port: 4500 },
    { name: 'valid', port: 1 },
    { name: 'valid', port: 4500.5 },
  ])('rejects invalid options without writes: %o', async (options) => {
    const tree = createTreeWithEmptyWorkspace();
    const before = tree.listChanges();
    await expect(generate(tree, options)).rejects.toThrow();
    expect(tree.listChanges()).toEqual(before);
  });
  it('refuses an existing destination and a missing capability index', async () => {
    const tree = createTreeWithEmptyWorkspace();
    tree.write('apps/taken/AGENTS.md', 'existing');
    const before = tree.listChanges();
    await expect(generate(tree, { name: 'taken', port: 4500 })).rejects.toThrow(
      'already exists',
    );
    expect(tree.listChanges()).toEqual(before);
    await expect(
      generate(tree, { name: 'new-ui', port: 4500 }),
    ).rejects.toThrow('capability index');
    expect(tree.listChanges()).toEqual(before);
  });
});

it('refuses a configured port before writes', async () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write('eslint.config.mjs', 'export default [];\n');
  tree.write('docs/capabilities.md', 'index');
  addProjectConfiguration(tree, 'existing', {
    root: 'apps/existing',
    projectType: 'application',
  });
  tree.write(
    'apps/existing/vite.config.mts',
    'export default { server: { port: 4500 } }',
  );
  const before = tree.listChanges();
  await expect(generate(tree, { name: 'new-ui', port: 4500 })).rejects.toThrow(
    'Port already',
  );
  expect(tree.listChanges()).toEqual(before);
});

it('places the preview feature under frontend ownership with a primitive theme', async () => {
  const tree = createTreeWithEmptyWorkspace();
  tree.write('eslint.config.mjs', 'export default [];\n');
  tree.write('docs/capabilities.md', 'index');
  await generate(tree, { name: 'preview', port: 4600 });
  const feature = JSON.parse(tree.read('libs/preview/frontend/feature/project.json', 'utf8')!);
  expect(feature.tags).toEqual(['scope:preview', 'platform:frontend', 'type:feature']);
  expect(tree.exists('libs/preview/frontend/feature/src/marketing.tsx')).toBe(true);
  const styles = tree.read('apps/preview/src/styles.css', 'utf8')!;
  expect(styles).toContain("@source '../../../libs/preview/frontend/feature/src';");
  const raw = [...styles.matchAll(/(--[\w-]+):\s*([^;]+);/g)].filter(([, , value]) => /#[0-9a-f]{3,8}\b/i.test(value));
  expect(raw.length).toBeGreaterThan(0);
  expect(raw.every(([, name]) => name.startsWith('--preview-'))).toBe(true);
  expect(tree.read('libs/preview/frontend/feature/AGENTS.md', 'utf8')).toContain('](../../../../AGENTS.md)');
}, 30_000);
