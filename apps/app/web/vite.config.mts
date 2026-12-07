import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({
  root: import.meta.dirname,
  plugins: [
    react(),
    tailwind(),
    tsconfigPaths({ projects: ['../../../tsconfig.base.json'] }),
  ],
  server: {
    port: 4400,
    host: '127.0.0.1',
    proxy: { '/api': { target: 'http://127.0.0.1:4401', changeOrigin: false } },
  },
  build: { outDir: '../../../dist/apps/app-web', emptyOutDir: true },
});
