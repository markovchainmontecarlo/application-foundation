import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    include: ['tools/scaffolding/src/**/*.spec.ts'],
    environment: 'node',
    testTimeout: 60000,
  },
});
