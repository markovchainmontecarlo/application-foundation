import { defineConfig } from 'vitest/config';

// Load the Nx native binding in place (see the root vitest.config.mts).
process.env['NX_SKIP_NATIVE_FILE_CACHE'] ??= 'true';

export default defineConfig({
  test: {
    include: ['tools/eslint-plugin-architecture/**/*.spec.{ts,mts,mjs}'],
    // Seeded graph fixtures include a deliberate spec-named source file, not a test.
    exclude: ['**/node_modules/**', 'tools/eslint-plugin-architecture/fixtures/**'],
    environment: 'node',
  },
});
