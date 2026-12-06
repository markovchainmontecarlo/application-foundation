import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { rootScript } from './journey';

/**
 * Local qualification of the application lifecycle (`tools/apps.ts`), run by
 * `nx run scaffolding:smoke-lifecycle` inside the disposable workspace copy.
 *
 * Prerequisites (explicit, never started or reused implicitly): PostgreSQL on
 * 127.0.0.1:5440, where generated applications keep their databases, with the local
 * admin account or POSTGRES_ADMIN_URL; the Playwright Chromium browser.
 *
 * It makes the copy a Git repository, then prepares a spare and creates applications
 * through the root scripts: the spare's database is created automatically, creation
 * claims the running spare and returns only its JSON result, the foundation's Git
 * status never changes, web and API source edits reach the running application, saving
 * commits and pushes only the application's files with the foundation revision, another
 * application's role cannot open its database, a stopped spare is started on creation,
 * creation without a spare prepares one, an application without identity settings
 * starts with its account routes answering 404 and refuses to start with only one,
 * an application whose supervisor was killed still stops, and stopping stops every
 * server. Every application, role, database and process it creates is removed afterwards.
 */
export async function connectedLifecycle({ directory, env }: { directory: string; env: NodeJS.ProcessEnv }) {
  const state = join(directory, '.apps');
  const remote = mkdtempSync(join(tmpdir(), 'lifecycle-remote-'));
  const foreground: ChildProcess[] = [];
  const script = (name: string, ...args: string[]) => rootScript(directory, env, name, args);
  const git = (...args: string[]) => {
    const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8' });
    if (result.status !== 0) throw Error(`git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  const ids = (kind: string) =>
    existsSync(state) ? readdirSync(state).filter((f) => f.endsWith(`.${kind}`)).map((f) => f.slice(0, -kind.length - 1)) : [];
  const values = (id: string) => parse(readFileSync(join(directory, `apps/${id}-api/.env.example`)));
  const web = (id: string) => values(id).WEB_ORIGIN;
  const api = (id: string) => `http://127.0.0.1:${values(id).PORT}`;
  const answers = async (id: string) => {
    try {
      const responses = await Promise.all([web(id), `${api(id)}/api/health`].map((url) => fetch(url, { signal: AbortSignal.timeout(2000) })));
      return responses.every((response) => response.ok);
    } catch {
      return false;
    }
  };
  const until = async (what: string, check: () => Promise<boolean> | boolean, seconds = 180) => {
    for (let waited = 0; waited < seconds * 1000; waited += 250) {
      if (await check()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw Error(`Timed out waiting until ${what}`);
  };
  const create = (title: string) => {
    const stdout = script('app:create', title);
    try {
      return JSON.parse(stdout) as { id: string; title: string; web: string; api: string; prepared: boolean; started: boolean };
    } catch {
      throw Error(`app:create did not print only its JSON result:\n${stdout}`);
    }
  };
  const stopped = (id: string) => until(`${id}'s servers exit`, async () => !(await answers(id)) && running([id]).length === 0, 30);
  const preparing = () => existsSync(join(state, 'prepare.lock'));
  const edit = (file: string, from: string, to: string) => {
    const path = join(directory, file);
    const text = readFileSync(path, 'utf8');
    if (!text.includes(from)) throw Error(`Lifecycle edit did not match ${file}`);
    writeFileSync(path, text.replace(from, to));
  };
  const step = (text: string) => console.log(`Lifecycle: ${text}`);

  try {
    // 1. The copy is a Git repository, so the tool hides applications from it and records its revision.
    git('init', '-q', '-b', 'main');
    git('add', '-A', '--', '.', ':!node_modules');
    git('-c', 'user.name=Lifecycle check', '-c', 'user.email=lifecycle@example.test', 'commit', '-q', '--no-gpg-sign', '-m', 'Foundation');
    const foundation = git('rev-parse', 'HEAD');
    const status = git('status', '--porcelain');
    const unchanged = (when: string) => {
      if (git('status', '--porcelain') !== status) throw Error(`The foundation's Git status changed ${when}:\n${git('status', '--porcelain')}`);
    };

    // 2. Preparation generates, provisions, builds, gives the spare its own repository and starts it.
    if (script('app:prepare') !== '') throw Error('app:prepare wrote to standard output');
    const [spare, ...others] = ids('spare');
    if (!spare || others.length) throw Error(`Expected one prepared application, found ${ids('spare').join(', ')}`);
    if (!(await answers(spare))) throw Error(`The prepared application ${spare} does not answer`);
    unchanged('after preparation');
    const appGit = (id: string, ...args: string[]) => git('--git-dir', join(state, `${id}.git`), ...args);
    if (appGit(spare, 'rev-list', '--count', 'HEAD') !== '1') throw Error(`${spare}'s repository does not start with one commit`);
    const own = (id: string) => (file: string) => [`apps/${id}-web/`, `apps/${id}-api/`, `libs/${id}/`].some((p) => file.startsWith(p));
    const foreign = appGit(spare, 'ls-files').split('\n').filter((file) => !own(spare)(file));
    if (foreign.length) throw Error(`${spare}'s repository tracks other files: ${foreign.slice(0, 5).join(', ')}`);
    step(`prepared ${spare}; it answers, its repository holds only its files, the foundation is unchanged`);

    // 3. Creation claims the running spare and returns its JSON result; a replacement is prepared unasked.
    const created = create('Lifecycle check');
    if (created.id !== spare || created.prepared || created.started)
      throw Error(`Creation did not claim the running spare: ${JSON.stringify(created)}`);
    if (!(await (await fetch(created.web)).text()).includes('<title>Lifecycle check</title>'))
      throw Error('The created application does not serve its title');
    if (!(await answers(created.id))) throw Error('The created application does not answer');
    unchanged('after creation');
    await until('a replacement is prepared', () => ids('spare').length === 1 && !preparing(), 300);
    const [replacement] = ids('spare');
    step(`created ${created.id} from the running spare; replacement ${replacement} prepared in the background`);

    // 4. Source edits reach the running application without a rebuild or restart.
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      await page.goto(created.web);
      await page.getByRole('heading', { name: 'Hello world', level: 1 }).waitFor();
      edit(`libs/${created.id}/frontend/feature/src/product-feature.tsx`, 'Hello world', 'Hello lifecycle');
      await page.getByRole('heading', { name: 'Hello lifecycle', level: 1 }).waitFor({ timeout: 30000 });
    } finally {
      await browser.close();
    }
    edit(`libs/${created.id}/api/src/transport/health.controller.ts`, "status: 'ok'", "status: 'edited'");
    await until('the API edit is served', async () => {
      try {
        return ((await (await fetch(`${created.api}/api/health`)).json()) as { status: string }).status === 'edited';
      } catch {
        return false;
      }
    }, 60);
    step('a web edit reached the open page without a reload and an API edit was served without a restart');

    // 5. Saving commits the application's files with the foundation revision and pushes to origin.
    git('init', '-q', '--bare', '-b', 'main', remote);
    appGit(created.id, 'remote', 'add', 'origin', remote);
    script('app:save', created.id, 'Lifecycle save');
    if (git('--git-dir', remote, 'rev-parse', 'main') !== appGit(created.id, 'rev-parse', 'HEAD')) throw Error('Saving did not push');
    if (appGit(created.id, 'log', '-1', '--format=%s') !== 'Lifecycle save') throw Error('Saving did not commit');
    const recorded = JSON.parse(readFileSync(join(directory, `libs/${created.id}/foundation.json`), 'utf8')).foundation;
    if (recorded !== foundation) throw Error(`Saving recorded foundation ${recorded}, not ${foundation}`);
    if (appGit(created.id, 'ls-files').split('\n').some((file) => !own(created.id)(file))) throw Error('The saved repository tracks other files');
    unchanged('after saving');
    step('saving committed and pushed only the application with the foundation revision');

    // 6. Another application's role cannot open this application's database.
    const intruder = new URL(values(replacement).DATABASE_URL);
    intruder.pathname = new URL(values(created.id).DATABASE_URL).pathname;
    const client = new Client({ connectionString: intruder.href });
    const opened = await client.connect().then(() => true, () => false);
    await client.end().catch(() => undefined);
    if (opened) throw Error(`${replacement}'s role opened ${created.id}'s database`);
    step(`${replacement}'s role was refused ${created.id}'s database`);

    // 7. A stopped spare is started on creation; creation without a spare prepares one first.
    script('app:stop', replacement);
    await stopped(replacement);
    const restarted = create('Restarted spare');
    if (restarted.id !== replacement || !restarted.started || restarted.prepared)
      throw Error(`Creation did not start the stopped spare: ${JSON.stringify(restarted)}`);
    const fresh = create('No spare');
    if ([created.id, restarted.id].includes(fresh.id) || !fresh.prepared || !(await answers(fresh.id)))
      throw Error(`Creation without a spare did not prepare one: ${JSON.stringify(fresh)}`);
    step(`creation started the stopped spare ${restarted.id} and prepared ${fresh.id} when none was ready`);

    // 8. Without identity settings the application starts in the foreground and has no accounts;
    //    with only one of them it refuses to start.
    const example = `apps/${created.id}-api/.env.example`;
    const identityLines = /^(IDENTITY_URL|PRODUCT_ID)=.*\n/gm;
    const original = readFileSync(join(directory, example), 'utf8');
    writeFileSync(join(directory, example), original.replace(identityLines, ''));
    script('app:stop', created.id);
    await stopped(created.id);
    const supervisor = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', '--tsconfig', 'tsconfig.base.json', 'tools/apps.ts', 'start', created.id], {
      cwd: directory,
      env,
      stdio: 'pipe',
    });
    foreground.push(supervisor);
    let output = '';
    supervisor.stdout?.on('data', (chunk) => (output += chunk));
    supervisor.stderr?.on('data', (chunk) => (output += chunk));
    await until(`${created.id} answers without identity`, () => answers(created.id), 60).catch((e) => {
      throw Error(`${e.message}; its output:\n${output.slice(-4000)}`);
    });
    const session = await fetch(`${created.web}/api/auth/get-session`);
    const message = ((await session.json()) as { message?: string }).message;
    if (session.status !== 404 || message !== 'Accounts are not configured for this application.')
      throw Error(`Account routes answered ${session.status} ${message} without identity`);
    const profile = await fetch(`${created.web}/api/profile`);
    if (profile.status !== 401) throw Error(`The protected profile answered ${profile.status} without identity`);
    script('app:stop', created.id);
    await stopped(created.id);
    await until('the foreground start exits', () => supervisor.exitCode !== null, 15);
    writeFileSync(join(directory, example), original.replace(/^PRODUCT_ID=.*\n/m, ''));
    const one = spawnSync(process.execPath, [`dist/apps/${created.id}-api/main.js`], {
      cwd: directory,
      env: { ...env, DOTENV_CONFIG_PATH: example },
      encoding: 'utf8',
      timeout: 20000,
    });
    if (one.status === 0 || one.status === null || !`${one.stdout}${one.stderr}`.includes('Supply both IDENTITY_URL and PRODUCT_ID or neither'))
      throw Error(`The API with only IDENTITY_URL did not refuse to start:\n${one.stdout}${one.stderr}`);
    writeFileSync(join(directory, example), original);
    step('without identity the application served no accounts and refused the profile; with one setting it refused to start');

    // 9. An application whose supervisor was killed still stops.
    const orphan = spawnSync('pgrep', ['-f', `tools/apps.ts start ${restarted.id}`], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
    if (!orphan.length) throw Error(`No supervisor found for ${restarted.id}`);
    for (const pid of orphan) process.kill(Number(pid), 'SIGKILL');
    script('app:stop', restarted.id);
    await stopped(restarted.id);
    step(`${restarted.id} stopped after its supervisor was killed`);

    // 10. Stopping every application stops every server.
    await until('background preparation finishes', () => !preparing(), 300);
    const all = ids('git');
    for (const id of all) script('app:stop', id);
    for (const id of all) await stopped(id);
    await until('no application process remains', () => running(all).length === 0, 15);
    unchanged('at the end');
    step(`stopped ${all.join(', ')}; no application process remains`);
    console.log('Application lifecycle check passed.');
  } finally {
    // Stop a background preparation, then every application, then remove their roles and databases.
    try {
      const holder = readFileSync(join(state, 'prepare.lock/pid'), 'utf8').trim();
      process.kill(-Number(spawnSync('ps', ['-o', 'pgid=', '-p', holder], { encoding: 'utf8' }).stdout.trim()), 'SIGKILL');
    } catch {
      // No preparation is running.
    }
    for (const child of foreground) child.kill('SIGTERM');
    const all = [...new Set([...ids('git'), ...ids('preparing'), ...ids('spare')])];
    for (const id of all)
      try {
        script('app:stop', id);
      } catch {
        // Reported by the step that failed.
      }
    await new Promise((resolve) => setTimeout(resolve, 2000));
    for (const pid of running(all))
      try {
        process.kill(pid, 'SIGKILL');
      } catch {
        // Already gone.
      }
    const admin = new Client({ connectionString: process.env.POSTGRES_ADMIN_URL ?? 'postgresql://foundation:local-development-only@127.0.0.1:5440/postgres' });
    try {
      await admin.connect();
      for (const id of all) {
        if (!existsSync(join(directory, `apps/${id}-api/.env.example`))) continue;
        const url = new URL(values(id).DATABASE_URL);
        await admin.query(`DROP DATABASE IF EXISTS ${admin.escapeIdentifier(url.pathname.slice(1))} WITH (FORCE)`);
        await admin.query(`DROP ROLE IF EXISTS ${admin.escapeIdentifier(url.username)}`);
      }
    } catch (e) {
      console.error(`Could not remove the applications' roles and databases (${all.join(', ')}): ${e}`);
    } finally {
      await admin.end().catch(() => undefined);
    }
    rmSync(remote, { recursive: true, force: true });
  }
}

/** Processes whose command names one of the applications. */
function running(ids: string[]) {
  return spawnSync('ps', ['-Ao', 'pid=,command='], { encoding: 'utf8' })
    .stdout.split('\n')
    .filter((line) => ids.some((id) => line.includes(id)) && !line.includes('ps -Ao'))
    .map((line) => Number(line.trim().split(/\s+/)[0]))
    .filter((pid) => pid !== process.pid);
}
