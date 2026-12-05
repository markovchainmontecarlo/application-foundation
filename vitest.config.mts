import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

// The generator specs call Nx workspace APIs in this process. Nx copies its
// native binding into a temporary directory before loading it and, where that
// directory is mounted noexec, silently falls back to a WebAssembly build whose
// `WorkspaceContext` is undefined. Loading the binding in place keeps the tests
// exercising the real Nx behaviour in constrained environments.
process.env['NX_SKIP_NATIVE_FILE_CACHE'] ??= 'true';

export default defineConfig({
  plugins: [tsconfigPaths({ projects: ['tsconfig.base.json'] })],
  test: {
    include: [
      'libs/**/*.spec.ts',
      'tools/seo/tests/**/*.spec.ts',
      'tools/scaffolding/src/**/*.spec.ts',
    ],
    environment: 'node',
  },
});
