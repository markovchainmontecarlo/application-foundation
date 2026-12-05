import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './libs/app/api/src/infrastructure/schema.ts',
  out: './libs/app/api/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
