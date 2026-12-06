import 'dotenv/config';
import { Client } from 'pg';

// Creates a product's PostgreSQL role and database from its DATABASE_URL when
// they are missing and closes the database to other roles. Existing objects are
// left unchanged, so repeated runs are harmless. The admin connection comes from
// POSTGRES_ADMIN_URL or defaults to the local compose admin account on the same
// host and port; product processes never receive it.
export async function provision(
  databaseUrl: string,
  adminUrl = process.env.POSTGRES_ADMIN_URL,
): Promise<string[]> {
  const { role, password, database, client } = target(databaseUrl, adminUrl);
  const created: string[] = [];
  await client.connect();
  try {
    const name = client.escapeIdentifier(database);
    const owner = client.escapeIdentifier(role);
    if (!(await client.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [role])).rowCount) {
      await client.query(
        `CREATE ROLE ${owner} LOGIN PASSWORD ${client.escapeLiteral(password)}`,
      );
      created.push(`role ${role}`);
    }
    if (!(await client.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) {
      await client.query(`CREATE DATABASE ${name} OWNER ${owner}`);
      created.push(`database ${database}`);
    }
    await client.query(`REVOKE CONNECT ON DATABASE ${name} FROM PUBLIC`);
    return created;
  } finally {
    await client.end();
  }
}

// Removes the role and database a DATABASE_URL names, disconnecting their sessions;
// missing objects are not an error.
export async function deprovision(
  databaseUrl: string,
  adminUrl = process.env.POSTGRES_ADMIN_URL,
): Promise<void> {
  const { role, database, client } = target(databaseUrl, adminUrl);
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS ${client.escapeIdentifier(database)} WITH (FORCE)`);
    await client.query(`DROP ROLE IF EXISTS ${client.escapeIdentifier(role)}`);
  } finally {
    await client.end();
  }
}

function target(databaseUrl: string, adminUrl: string | undefined) {
  const url = new URL(databaseUrl);
  const role = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!role || !password || !database)
    throw Error('DATABASE_URL must name a role, a password and a database');
  const client = new Client({
    connectionString:
      adminUrl ??
      `postgresql://foundation:local-development-only@${url.host}/postgres`,
  });
  return { role, password, database, client };
}

// Run as a command (tools/provision.ts) with DATABASE_URL from DOTENV_CONFIG_PATH.
if (/provision\.ts$/.test(process.argv[1] ?? '')) {
  const databaseUrl = process.env.DATABASE_URL;
  (databaseUrl
    ? provision(databaseUrl)
    : Promise.reject(Error('DATABASE_URL is not set'))
  )
    .then((created) => {
      for (const object of created) console.log(`Created ${object}.`);
      if (!created.length) console.log('Role and database already exist.');
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
