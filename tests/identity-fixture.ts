import { Pool } from 'pg';
export async function grant(email: string, product: string, enabled = true) {
  const pool = new Pool({
    connectionString:
      'postgresql://identity:local-identity-only@127.0.0.1:5442/identity',
    max: 1,
  });
  try {
    if (enabled)
      await pool.query(
        'INSERT INTO product_access(user_id,product_id) SELECT id,$2 FROM "user" WHERE email=$1 ON CONFLICT DO NOTHING',
        [email, product],
      );
    else
      await pool.query(
        'DELETE FROM product_access WHERE user_id=(SELECT id FROM "user" WHERE email=$1) AND product_id=$2',
        [email, product],
      );
  } finally {
    await pool.end();
  }
}
