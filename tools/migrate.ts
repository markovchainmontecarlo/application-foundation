import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { readProductEnvironment as readEnvironment } from '../libs/shared/identity/src/consumer';

// Applies a product's reviewed Drizzle migrations to its configured business
// database. Usage: migrate.ts <migrations-folder>. Already-applied migrations are
// skipped, so repeated runs leave an up-to-date database unchanged.
async function main() {
  const [folder] = process.argv.slice(2);
  if (!folder) throw Error('Usage: migrate.ts <migrations-folder>');
  // drizzle-kit writes an empty journal when the schema defines no tables yet.
  const journal = join(folder, 'meta/_journal.json');
  if (!existsSync(journal) || JSON.parse(readFileSync(journal, 'utf8')).entries.length === 0) {
    console.log(
      `No migrations yet in ${folder}. Define tables in the product schema and run its db-generate target first; no business schema was applied.`,
    );
    return;
  }
  const env = readEnvironment();
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: folder });
    console.log(`Migrations in ${folder} are applied.`);
  } finally {
    await pool.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
