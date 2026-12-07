import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './apps/app/libs/api/src/infrastructure/schema.ts',
  out: './apps/app/libs/api/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
