import 'dotenv/config';
import { Pool } from 'pg';
import { getMigrations } from 'better-auth/db/migration';
import {
  createIdentity,
  readEnvironment,
} from '../libs/shared/identity/src/index';
async function main() {
  const env = readEnvironment(),
    pool = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  try {
    await (
      await getMigrations(createIdentity(env, pool).options)
    ).runMigrations();
    await pool.query(
      'CREATE TABLE IF NOT EXISTS product_access (user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, product_id text NOT NULL, PRIMARY KEY(user_id,product_id))',
    );
  } finally {
    await pool.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
