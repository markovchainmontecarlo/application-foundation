import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { delimiter, join } from 'node:path';
import { chromium } from '@playwright/test';

/**
 * Connected qualification of a freshly generated product, run by
 * `nx run scaffolding:smoke-journey` inside the disposable workspace copy.
 *
 * Prerequisites (explicit, never started or reused implicitly):
 * - FOUNDATION_JOURNEY_POSTGRES_URL: admin URL of an operator-selected local PostgreSQL
 *   server allowed to create roles and databases;
 * - FOUNDATION_JOURNEY_SMTP_URL and FOUNDATION_JOURNEY_MAILPIT_URL: a local Mailpit;
 * - psql on PATH and the Playwright Chromium browser.
 *
 * It follows the generated instructions: creates the product role/database with the
 * documented statements, reports the empty migration state, generates transport and
 * runs lint/typecheck/build/prune, then adds a disposable evidence table, generates and
 * applies its migration twice, and adds a disposable `/account` screen that mounts
 * `AccountGate` and the generated profile query. In the browser it confirms the anonymous
 * Hello world landing page has no shell or account form, checks that a root `--primary`
 * change reaches the account form's submit `Button` and that a form-scoped
 * `--control-height` change reaches that `Button` and the password `Input`, then drives
 * registration, verification, grant, the database-backed profile and sign-out. Shared identity runs on
 * its own database and port with the generated origin trusted as documented. Every role,
 * database and process it creates is removed afterwards.
 */
export async function connectedJourney({
  directory,
  env,
  nxCli,
}: {
  directory: string;
  env: NodeJS.ProcessEnv;
  nxCli: string;
}) {
  const required = (name: string) => {
    const value = process.env[name];
    if (!value) throw Error(`Set ${name}; see tools/scaffolding/journey.ts for the connected-journey prerequisites.`);
    return value;
  };
  const admin = new URL(required('FOUNDATION_JOURNEY_POSTGRES_URL'));
  const smtp = required('FOUNDATION_JOURNEY_SMTP_URL');
  const mailpit = required('FOUNDATION_JOURNEY_MAILPIT_URL');
  const name = `journey-${Date.now().toString(36)}`;
  const database = name.replaceAll('-', '_');
  const identityDatabase = `${database}_identity`;
  const [webPort, apiPort, identityPort] = [await freePort(), await freePort(), await freePort()];
  const web = `http://127.0.0.1:${webPort}`;
  const identity = `http://127.0.0.1:${identityPort}`;
  const processes: Array<{ label: string; child: ChildProcess; log: string[] }> = [];
  const provisioned: string[] = [];

  const psql = (url: string, ...statements: string[]) =>
    execFileSync('psql', [url, '-v', 'ON_ERROR_STOP=1', '-Atq', ...statements.flatMap((sql) => ['-c', sql])], {
      encoding: 'utf8',
    }).trim();
  const nx = (args: string[], extra: NodeJS.ProcessEnv = {}) => {
    const output = execFileSync(process.execPath, [nxCli, ...args], {
      cwd: directory,
      env: { ...env, ...extra },
      encoding: 'utf8',
      timeout: 600000,
    });
    process.stdout.write(output);
    return output;
  };
  /** Runs a documented root script with arguments, as `npm run <name> -- …` would. */
  const rootScript = (script: string, args: string[], extra: NodeJS.ProcessEnv) => {
    const text = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).scripts[script];
    const result = spawnSync('/bin/sh', ['-c', `${text} "$@"`, script, ...args], {
      cwd: directory,
      env: { ...env, ...extra, PATH: [join(directory, 'node_modules/.bin'), env.PATH].join(delimiter) },
      encoding: 'utf8',
      timeout: 300000,
    });
    if (result.status !== 0) throw Error(`${script} failed:\n${result.stdout}${result.stderr}`);
    return result.stdout;
  };
  const edit = (file: string, from: string, to: string) => {
    const path = join(directory, file);
    const text = readFileSync(path, 'utf8');
    if (!text.includes(from)) throw Error(`Journey evidence edit did not match ${file}`);
    writeFileSync(path, text.replace(from, to));
  };
  const start = (label: string, args: string[], extra: NodeJS.ProcessEnv) => {
    const child = spawn(process.execPath, args, { cwd: directory, env: { ...env, ...extra }, stdio: 'pipe' });
    const log: string[] = [];
    child.stdout?.on('data', (chunk) => log.push(String(chunk)));
    child.stderr?.on('data', (chunk) => log.push(String(chunk)));
    processes.push({ label, child, log });
  };

  try {
    nx([
      'generate',
      '@application-foundation/scaffolding:product',
      `--name=${name}`,
      `--webPort=${webPort}`,
      `--apiPort=${apiPort}`,
      '--interactive=false',
    ]);

    // 1. Product database from the generated instructions, on the selected server.
    const instructions = readFileSync(join(directory, `apps/${name}-web/AGENTS.md`), 'utf8');
    const statements = [...instructions.matchAll(/-c "([^"]+)"/g)].map((match) => match[1]);
    if (statements.length !== 2 || !statements[0].startsWith('CREATE ROLE') || !statements[1].startsWith('CREATE DATABASE'))
      throw Error('Generated instructions do not contain the role/database statements');
    provisioned.push('role', 'database');
    psql(admin.href, ...statements);
    const example = readFileSync(join(directory, `apps/${name}-api/.env.example`), 'utf8');
    const productUrl = new URL(/^DATABASE_URL=(.+)$/m.exec(example)![1]);
    productUrl.hostname = admin.hostname;
    productUrl.port = admin.port;
    const productEnv = { DATABASE_URL: productUrl.href, IDENTITY_URL: identity };
    if (!nx(['run', `${name}-api:db-migrate`], productEnv).includes('No migrations yet'))
      throw Error('db-migrate did not report the empty migration state');

    // 2. Generated transport, lint, types, build and packaging of the scaffold.
    nx(['run', `${name}-api:api-generate`]);
    if (!existsSync(join(directory, `libs/${name}/frontend/api-client/src/schema.d.ts`)))
      throw Error('Transport generation produced no client schema');
    nx(['run-many', '-t', 'build,typecheck,lint', `--projects=tag:scope:${name}`]);
    nx(['run', `${name}-api:prune`]);

    // 3. Disposable evidence schema, following the layer conventions, to prove the
    //    generated migration targets and the database-backed browser path.
    const api = `libs/${name}/api/src`;
    mkdirSync(join(directory, `${api}/application`));
    writeFileSync(
      join(directory, `${api}/infrastructure/schema.ts`),
      "import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';\n// Qualification evidence only.\nexport const journeyVisits = pgTable('journey_visit', {\n  id: uuid('id').defaultRandom().primaryKey(),\n  userId: text('user_id').notNull(),\n  visitedAt: timestamp('visited_at', { withTimezone: true }).defaultNow().notNull(),\n});\n",
    );
    writeFileSync(
      join(directory, `${api}/application/visit-log.ts`),
      '/** Records that a verified account opened its profile. */\nexport type RecordVisit = (userId: string) => Promise<void>;\n',
    );
    writeFileSync(
      join(directory, `${api}/infrastructure/visit-log.ts`),
      "import type { RecordVisit } from '../application/visit-log';\nimport type { Database } from './database';\nimport { journeyVisits } from './schema';\nexport const createVisitLog = (db: Database): RecordVisit => async (userId) => {\n  await db.insert(journeyVisits).values({ userId });\n};\n",
    );
    edit(`${api}/transport/tokens.ts`, "export const AUTH = Symbol(", "export const VISITS = Symbol('visits');\nexport const AUTH = Symbol(");
    edit(`${api}/transport/profile.controller.ts`, "import { AUTH } from './tokens';", "import type { RecordVisit } from '../application/visit-log';\nimport { AUTH, VISITS } from './tokens';");
    edit(
      `${api}/transport/profile.controller.ts`,
      'constructor(@Inject(AUTH) private readonly auth: Identity) {}',
      'constructor(\n    @Inject(AUTH) private readonly auth: Identity,\n    @Inject(VISITS) private readonly recordVisit: RecordVisit,\n  ) {}',
    );
    edit(`${api}/transport/profile.controller.ts`, '    return { name: user.name };', '    await this.recordVisit(user.id);\n    return { name: user.name };');
    edit(`${api}/composition/product-api.module.ts`, "import { createDatabase, createPool } from '../infrastructure/database';", "import { createDatabase, createPool, type Database } from '../infrastructure/database';\nimport { createVisitLog } from '../infrastructure/visit-log';");
    edit(`${api}/composition/product-api.module.ts`, "import { AUTH } from '../transport/tokens';", "import { AUTH, VISITS } from '../transport/tokens';");
    edit(
      `${api}/composition/product-api.module.ts`,
      '    { provide: AUTH, useFactory:',
      '    { provide: VISITS, inject: [DATABASE], useFactory: (db: Database) => createVisitLog(db) },\n    { provide: AUTH, useFactory:',
    );
    edit(`${api}/index.ts`, "export { AUTH } from './transport/tokens';", "export { AUTH, VISITS } from './transport/tokens';");
    // Disposable signed-in screen at /account; the generated landing page stays at /.
    const feature = `libs/${name}/frontend/feature/src`;
    writeFileSync(
      join(directory, `${feature}/journey-account.tsx`),
      `import { AccountGate } from '@application-foundation/shared-account';\nimport { Button } from '@application-foundation/shared-ui';\nimport { useProfile } from '@application-foundation/${name}-data-access';\n// Qualification evidence only.\nfunction Profile({ signOut }: { signOut: () => Promise<void> }) {\n  const query = useProfile();\n  return (\n    <main>\n      {query.isPending ? <p role="status">Loading profile…</p> : query.error ? <p role="alert">{query.error.message}</p> : <p>Welcome, {query.data?.displayName}.</p>}\n      <Button onClick={() => void signOut()}>Sign out</Button>\n    </main>\n  );\n}\nexport function JourneyAccount() {\n  return <AccountGate>{(account) => <Profile signOut={account.signOut} />}</AccountGate>;\n}\n`,
    );
    edit(`${feature}/product-feature.tsx`, 'export function ProductFeature() {', 'function Landing() {');
    writeFileSync(
      join(directory, `${feature}/product-feature.tsx`),
      `import { JourneyAccount } from './journey-account';\n${readFileSync(join(directory, `${feature}/product-feature.tsx`), 'utf8')}\nexport function ProductFeature() {\n  return window.location.pathname === '/account' ? <JourneyAccount /> : <Landing />;\n}\n`,
    );
    nx(['run', `${name}-api:db-generate`], productEnv);
    const migrations = join(directory, `libs/${name}/api/migrations`);
    const sql = readdirSync(migrations).filter((file) => file.endsWith('.sql'));
    if (sql.length !== 1 || !readFileSync(join(migrations, sql[0]), 'utf8').includes('CREATE TABLE "journey_visit"'))
      throw Error('db-generate did not produce the evidence table migration');
    const applied = () => psql(productUrl.href, 'SELECT count(*) FROM drizzle.__drizzle_migrations');
    nx(['run', `${name}-api:db-migrate`], productEnv);
    if (applied() !== '1') throw Error('db-migrate did not apply the generated migration');
    nx(['run', `${name}-api:db-migrate`], productEnv);
    if (applied() !== '1') throw Error('A repeated db-migrate changed the migration history');
    nx(['run-many', '-t', 'build,typecheck,lint', `--projects=tag:scope:${name}`]);
    nx(['run', 'identity-api:build']);

    // 4. Identity on its own database with the generated origin trusted, as documented.
    provisioned.push('identity');
    psql(admin.href, `CREATE DATABASE ${identityDatabase}`);
    const identityUrl = new URL(productUrl.href);
    identityUrl.username = admin.username;
    identityUrl.password = admin.password;
    identityUrl.pathname = `/${identityDatabase}`;
    const identityEnv = { DATABASE_URL: identityUrl.href };
    rootScript('identity:migrate', [], identityEnv);
    start('identity', ['dist/apps/identity-api/main.js'], {
      ...identityEnv,
      DOTENV_CONFIG_PATH: 'apps/identity-api/.env.example',
      PORT: String(identityPort),
      BETTER_AUTH_URL: identity,
      WEB_ORIGIN: web,
      TRUSTED_ORIGINS: web,
      SMTP_URL: smtp,
    });
    start('api', [`dist/apps/${name}-api/main.js`], { ...productEnv, DOTENV_CONFIG_PATH: `apps/${name}-api/.env.example` });
    start('web', [join(directory, 'node_modules/vite/bin/vite.js'), '--config', `apps/${name}-web/vite.config.mts`], {});
    await waitFor(`${identity}/health`);
    await waitFor(`http://127.0.0.1:${apiPort}/api/health`);
    await waitFor(web);
    const anonymous = await fetch(`${web}/api/profile`);
    if (anonymous.status !== 401) throw Error(`Anonymous profile returned ${anonymous.status}`);

    // 5. Browser journey: anonymous landing page, token propagation to the account form's
    //    shared controls, then register, verify, grant, the database-backed profile and
    //    sign-out through AccountGate.
    const email = `${name}@example.test`;
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.goto(web);
      await page.getByRole('heading', { name: 'Hello world', level: 1 }).waitFor();
      for (const [label, locator] of [
        ['banner', page.getByRole('banner')],
        ['navigation', page.getByRole('navigation')],
        ['account form', page.getByLabel('Password')],
      ] as const)
        if ((await locator.count()) !== 0) throw Error(`The anonymous landing page shows a ${label}`);
      await page.goto(`${web}/account`);
      // Token changes at the root and at the form's scope reach the shared controls it renders.
      const submit = page.getByRole('button', { name: 'Sign in', exact: true });
      await submit.waitFor();
      const controls = {
        'submit Button': await submit.elementHandle(),
        'password Input': await page.getByLabel('Password', { exact: true }).elementHandle(),
      };
      const reaches = (token: string, control: keyof typeof controls, property: 'backgroundColor' | 'height', value: string) =>
        page
          .waitForFunction(
            ({ element, property, value }) => element !== null && getComputedStyle(element)[property] === value,
            { element: controls[control], property, value },
            { timeout: 5000 },
          )
          .catch(() => {
            throw Error(`${token} did not reach the account form's ${control} (expected ${property} ${value})`);
          });
      await page.evaluate(() => document.documentElement.style.setProperty('--primary', 'rgb(1, 2, 3)'));
      await reaches('A root --primary change', 'submit Button', 'backgroundColor', 'rgb(1, 2, 3)');
      await page.evaluate(() => document.querySelector('form')?.style.setProperty('--control-height', '60px'));
      await reaches('A form-scoped --control-height change', 'submit Button', 'height', '60px');
      await reaches('A form-scoped --control-height change', 'password Input', 'height', '60px');
      await page.evaluate(() => {
        document.documentElement.style.removeProperty('--primary');
        document.querySelector('form')?.style.removeProperty('--control-height');
      });
      await page.getByRole('button', { name: 'Create account', exact: true }).click();
      await page.getByLabel('Name', { exact: true }).fill('Journey User');
      await page.getByLabel('Username', { exact: true }).fill(database.replaceAll('_', ''));
      await page.getByLabel('Email', { exact: true }).fill(email);
      await page.getByLabel('Password', { exact: true }).fill('Journey-password-123!');
      await page.getByRole('button', { name: 'Register', exact: true }).click();
      await page.getByText('Check your email to verify your account.').waitFor();
      const verification = await verificationLink(mailpit, email);
      rootScript('identity:access', ['grant', email, name], identityEnv);
      await page.goto(verification);
      await page.goto(`${web}/account`);
      await page.getByText('Welcome, Journey User.').waitFor({ timeout: 30000 });
      const userId = psql(identityUrl.href, `SELECT id FROM "user" WHERE email='${email}'`);
      const visits = () => psql(productUrl.href, `SELECT count(*) FROM journey_visit WHERE user_id='${userId}'`);
      if (visits() === '0') throw Error('The browser profile did not reach the product database');
      const before = Number(visits());
      await page.reload();
      await page.getByText('Welcome, Journey User.').waitFor({ timeout: 30000 });
      if (Number(visits()) <= before) throw Error('Reloading did not record another visit');

      // 6. Signing out discards the protected profile and returns to the account form.
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await page.getByRole('heading', { name: 'Welcome back' }).waitFor();
      if ((await page.getByText('Welcome, Journey User.').count()) !== 0) throw Error('Profile data remained after sign-out');
      const signedOut = await page.evaluate(async () => (await fetch('/api/profile')).status);
      if (signedOut !== 401) throw Error(`Signed-out profile returned ${signedOut}`);
      console.log(`Connected journey passed: ${name} web ${web}, API ${apiPort}, identity ${identityPort}, ${visits()} recorded visits, anonymous Hello world without shell, --primary and --control-height reached the account form's Button and Input, sign-out cleared the profile.`);
    } finally {
      await browser.close();
    }
  } catch (error) {
    for (const { label, log } of processes) console.error(`--- ${label} log ---\n${log.join('').slice(-4000)}`);
    throw error;
  } finally {
    for (const { child } of processes) child.kill('SIGTERM');
    await Promise.all(processes.map(({ child }) => (child.exitCode === null ? new Promise((done) => child.once('exit', done)) : null)));
    if (provisioned.includes('identity')) psql(admin.href, `DROP DATABASE IF EXISTS ${identityDatabase} WITH (FORCE)`);
    if (provisioned.includes('database')) psql(admin.href, `DROP DATABASE IF EXISTS ${database} WITH (FORCE)`, `DROP ROLE IF EXISTS ${database}`);
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

async function waitFor(url: string) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error(`${url} did not become ready`);
}

async function verificationLink(mailpit: string, email: string): Promise<string> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const { messages } = (await (await fetch(`${mailpit}/api/v1/messages`)).json()) as {
      messages: Array<{ ID: string; To: Array<{ Address: string }> }>;
    };
    const message = messages.find((candidate) => candidate.To.some((to) => to.Address === email));
    if (message) {
      const detail = (await (await fetch(`${mailpit}/api/v1/message/${message.ID}`)).json()) as { Text: string };
      return detail.Text.trim();
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error(`No verification email reached ${email}`);
}
