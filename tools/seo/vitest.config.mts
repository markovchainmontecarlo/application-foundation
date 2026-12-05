import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { include: ['tools/seo/tests/**/*.spec.ts'], environment: 'node' },
});
