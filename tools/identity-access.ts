import 'dotenv/config';
import { Pool } from 'pg';
import { readEnvironment } from '../libs/shared/identity/src/index';
async function main() {
  const [action, email, product] = process.argv.slice(2);
  if (!['grant', 'revoke'].includes(action) || !email || !product)
    throw Error('Usage: identity-access.ts grant|revoke email product');
  const pool = new Pool({
    connectionString: readEnvironment().DATABASE_URL,
    max: 1,
  });
  try {
    const result = await pool.query('SELECT id FROM "user" WHERE email=$1', [
      email,
    ]);
    if (!result.rowCount) throw Error('Account does not exist');
    if (action === 'grant')
      await pool.query(
        'INSERT INTO product_access(user_id,product_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [result.rows[0].id, product],
      );
    else
      await pool.query(
        'DELETE FROM product_access WHERE user_id=$1 AND product_id=$2',
        [result.rows[0].id, product],
      );
  } finally {
    await pool.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
