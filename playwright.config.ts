import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4400', trace: 'retain-on-failure' },
  webServer: [
    {
      command:
        'DOTENV_CONFIG_PATH=apps/identity-api/.env.example node dist/apps/identity-api/main.js',
      url: 'http://127.0.0.1:4441/health',
      reuseExistingServer: false,
    },
    {
      command:
        'DOTENV_CONFIG_PATH=apps/app-api/.env.example node dist/apps/app-api/main.js',
      url: 'http://127.0.0.1:4401/api/health',
      reuseExistingServer: false,
      timeout: 60000,
    },
    {
      command: 'npx vite --config apps/app-web/vite.config.mts',
      url: 'http://127.0.0.1:4400',
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
});
