import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { deprovision, provision } from './provision';

// Owns an application's local life in the monorepo: prepare, create, start, stop
// and save. Creation is fast because the slow work (generation, database, API
// build, first start) happens ahead of time on a prepared spare.
//
// All state is files under .apps/ and the answers of running servers:
//   .apps/<id>.git        the application's own Git directory
//   .apps/<id>.preparing  an application being prepared
//   .apps/<id>.spare      a prepared application nobody has claimed
//   .apps/<id>.pid        the process groups of a running application's servers
//   .apps/<id>.log        the output of an application started in the background
//   .apps/prepare.lock/   held while a preparation runs (holds the holder's pid)
//   .apps/prepare.log     background preparation output
// There is no registry, gateway or supervising service.
//
// Only create writes to standard output, and only its JSON result; progress and
// the output of the commands it runs go to standard error.
//
// Usage: apps.ts prepare | create [title] | start <id> | stop <id> | save <id> [message]

const root = process.cwd();
const state = join(root, '.apps');
const nx = ['node_modules/nx/dist/bin/nx.js'];
const tool = ['node_modules/tsx/dist/cli.mjs', '--tsconfig', 'tsconfig.base.json', 'tools/apps.ts'];
const localAdminUrl = 'postgresql://foundation:local-development-only@127.0.0.1:5440/postgres';

const paths = (id: string) => [`apps/${id}-web`, `apps/${id}-api`, `libs/${id}`];
const gitDir = (id: string) => join(state, `${id}.git`);
const marker = (id: string, kind: string) => join(state, `${id}.${kind}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function run(command: string[], env: NodeJS.ProcessEnv = process.env) {
  const result = spawnSync(process.execPath, command, { cwd: root, env, stdio: ['inherit', 2, 2] });
  if (result.status !== 0) throw Error(`Failed: ${command.join(' ')}`);
}

function git(args: string[], env: NodeJS.ProcessEnv = process.env) {
  const result = spawnSync('git', args, { cwd: root, env, encoding: 'utf8' });
  if (result.status !== 0) throw Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout.trim();
}

const nxEnv = () => ({ ...process.env, NX_SKIP_NATIVE_FILE_CACHE: 'true' });

// The application's environment example is its configuration; its processes never
// receive the admin connection.
function appEnv(id: string) {
  const file = `apps/${id}-api/.env.example`;
  const values = parse(readFileSync(join(root, file)));
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...values,
    DOTENV_CONFIG_PATH: file,
    NX_SKIP_NATIVE_FILE_CACHE: 'true',
  };
  delete env.POSTGRES_ADMIN_URL;
  return {
    values,
    env,
    web: values.WEB_ORIGIN,
    api: `http://127.0.0.1:${values.PORT}`,
  };
}

async function answers(id: string) {
  const { web, api } = appEnv(id);
  try {
    const [page, health] = await Promise.all(
      [web, `${api}/api/health`].map((url) =>
        fetch(url, { signal: AbortSignal.timeout(2000) }),
      ),
    );
    return page.ok && health.ok;
  } catch {
    return false;
  }
}

function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

function detached(args: string[], log: string) {
  const out = openSync(log, 'a');
  spawn(process.execPath, args, {
    cwd: root,
    detached: true,
    stdio: ['ignore', out, out],
  }).unref();
}

async function startInBackground(id: string) {
  detached([...tool, 'start', id], marker(id, 'log'));
  for (let waited = 0; waited < 180_000; waited += 500) {
    if (await answers(id)) return;
    await sleep(500);
  }
  throw Error(`${id} did not answer; see .apps/${id}.log`);
}

// Runs the prepared API directly under node --watch beside a watch build and Vite,
// so the first response does not wait for a build and source edits still reach
// the running application.
async function supervise(id: string) {
  const { env, values } = appEnv(id);
  await provision(values.DATABASE_URL);
  if (!existsSync(join(root, `dist/apps/${id}-api/main.js`)))
    run([...nx, 'run', `${id}-api:build`], env);
  const children: ChildProcess[] = [
    ['--watch', `dist/apps/${id}-api/main.js`],
    [...nx, 'run', `${id}-api:build`, '--watch'],
    ['node_modules/vite/bin/vite.js', '--config', `apps/${id}-web/vite.config.mts`, '--strictPort'],
  ].map((args) =>
    // Each child leads its own process group so stopping reaches its descendants. None
    // takes the terminal (Vite's shortcuts and Nx's pseudo-terminal put it into raw
    // mode), so Ctrl-C still reaches this supervisor.
    spawn(process.execPath, args, {
      cwd: root,
      env: { ...env, NX_NATIVE_COMMAND_RUNNER: 'false' },
      stdio: ['ignore', 'inherit', 'inherit'],
      detached: true,
    }),
  );
  // The servers' own groups, so stop reaches them even when this supervisor is gone.
  mkdirSync(state, { recursive: true });
  writeFileSync(marker(id, 'pid'), children.map((child) => child.pid).join('\n'));
  // When one server exits, stop the others and leave.
  const exit = () => {
    if (existsSync(marker(id, 'pid'))) stop(id);
    process.exitCode = 0;
    setTimeout(() => process.exit(), 3000).unref();
  };
  for (const child of children) child.once('exit', exit);
  process.once('SIGINT', exit);
  process.once('SIGTERM', exit);
  console.error(`${id}: web ${appEnv(id).web}, API ${appEnv(id).api}`);
}

async function start(id: string, background: boolean) {
  if (!existsSync(join(root, `apps/${id}-api/.env.example`)))
    throw Error(`No application ${id} in this monorepo`);
  if (await answers(id)) {
    const { web, api } = appEnv(id);
    console.error(`${id} is running: web ${web}, API ${api}`);
    return false;
  }
  if (background) await startInBackground(id);
  else await supervise(id);
  return true;
}

// Signals each recorded server's process group whose command still names the
// application, so a recycled pid is never signalled.
function stop(id: string) {
  const file = marker(id, 'pid');
  const pids = existsSync(file) ? readFileSync(file, 'utf8').split('\n').map(Number) : [];
  rmSync(file, { force: true });
  let stopped = false;
  for (const pid of pids.filter(Number.isInteger)) {
    const command = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).stdout;
    if (!command.includes(`${id}-`)) continue;
    try {
      process.kill(-pid, 'SIGTERM');
      stopped = true;
    } catch {
      // Already gone.
    }
  }
  console.error(stopped ? `Stopping ${id}.` : `${id} was not running under this tool.`);
}

// The foundation's Git ignores created applications through a repository-local
// core.excludesFile; .git/info/exclude would hide them from Nx as well. The file
// starts as a copy of the excludes file Git applied before, so the user's own
// patterns keep applying.
function excludesFile() {
  const inside = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  return inside.status === 0 ? resolve(root, inside.stdout.trim(), 'info/apps-exclude') : undefined;
}

const excludeLines = (id: string) => paths(id).map((p) => `/${p}/`);

function hideFromFoundation(id: string) {
  const file = excludesFile();
  if (!file) return;
  if (git(['config', '--local', '--default', '', '--get', 'core.excludesFile']) !== file) {
    const configured = git(['config', '--default', '', '--get', 'core.excludesFile']);
    const xdg = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'git/ignore');
    const expanded = configured ? configured.replace(/^~(?=\/)/, homedir()) : xdg;
    const previous = isAbsolute(expanded) ? expanded : resolve(root, expanded);
    mkdirSync(resolve(file, '..'), { recursive: true });
    if (existsSync(previous) && !existsSync(file)) copyFileSync(previous, file);
    appendFileSync(file, '\n# Applications created with tools/apps.ts\n');
    git(['config', '--local', 'core.excludesFile', file]);
  }
  appendFileSync(file, excludeLines(id).map((line) => `${line}\n`).join(''));
}

function foundationRevision() {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  return head.status === 0 ? head.stdout.trim() : 'unknown';
}

function recordFoundation(id: string) {
  const revision = foundationRevision();
  writeFileSync(
    join(root, `libs/${id}/foundation.json`),
    JSON.stringify({ foundation: revision }, null, 2) + '\n',
  );
  return revision;
}

// The application's own repository tracks only its directories, over the same
// working files the monorepo runs.
function createRepository(id: string, revision: string) {
  const dir = gitDir(id);
  git(['init', '--bare', '-b', 'main', dir]);
  git(['--git-dir', dir, 'config', 'core.bare', 'false']);
  git(['--git-dir', dir, 'config', 'core.worktree', '../..']);
  writeFileSync(
    join(dir, 'info/exclude'),
    [
      '/*',
      '!/apps/',
      '/apps/*',
      `!/apps/${id}-web/`,
      `!/apps/${id}-api/`,
      '!/libs/',
      '/libs/*',
      `!/libs/${id}/`,
      '',
    ].join('\n'),
  );
  git(['--git-dir', dir, 'add', '-A', '--', ...paths(id)]);
  git([
    '--git-dir', dir, 'commit', '--no-gpg-sign', '-q',
    '-m', `Prepared from Application Foundation ${revision}`,
  ]);
}

function save(id: string, message: string) {
  const dir = gitDir(id);
  if (!existsSync(dir))
    throw Error(`${id} has no repository of its own; only applications made with app:create have one`);
  recordFoundation(id);
  git(['--git-dir', dir, 'add', '-A', '--', ...paths(id)]);
  const staged = spawnSync('git', ['--git-dir', dir, 'diff', '--cached', '--quiet'], { cwd: root });
  if (staged.status !== 0)
    git(['--git-dir', dir, 'commit', '--no-gpg-sign', '-q', '-m', message]);
  if (git(['--git-dir', dir, 'remote']).split('\n').includes('origin')) {
    git(['--git-dir', dir, 'push', '-q', 'origin', 'HEAD']);
    console.error(`Saved ${id} and pushed to origin.`);
  } else console.error(`Saved ${id}.`);
}

function idsWith(kind: string) {
  if (!existsSync(state)) return [];
  return readdirSync(state)
    .filter((f) => f.endsWith(`.${kind}`))
    .map((f) => f.slice(0, -kind.length - 1));
}

// Removes everything a preparation made: servers, role and database, files, its own
// repository and its lines in the foundation's excludes file. The role and database
// go first, so an unreachable server leaves the marker for the next preparation.
async function discard(id: string) {
  stop(id);
  const example = join(root, `apps/${id}-api/.env.example`);
  if (existsSync(example)) await deprovision(appEnv(id).values.DATABASE_URL);
  const excludes = excludesFile();
  if (excludes && existsSync(excludes)) {
    const lines = new Set(excludeLines(id));
    writeFileSync(
      excludes,
      readFileSync(excludes, 'utf8').split('\n').filter((line) => !lines.has(line)).join('\n'),
    );
  }
  for (const p of paths(id)) rmSync(join(root, p), { recursive: true, force: true });
  rmSync(join(root, `dist/apps/${id}-api`), { recursive: true, force: true });
  rmSync(gitDir(id), { recursive: true, force: true });
  for (const kind of ['preparing', 'spare', 'pid', 'log']) rmSync(marker(id, kind), { force: true });
}

// One preparation at a time; a holder that died releases the lock to the next caller.
async function lock() {
  const dir = join(state, 'prepare.lock');
  mkdirSync(state, { recursive: true });
  for (;;) {
    try {
      mkdirSync(dir);
      writeFileSync(join(dir, 'pid'), String(process.pid));
      return () => rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    let holder = NaN;
    try {
      holder = Number(readFileSync(join(dir, 'pid'), 'utf8'));
    } catch {
      // Missing pid: the holder was killed between creating the lock and writing it.
    }
    if (!Number.isInteger(holder) || !alive(holder)) rmSync(dir, { recursive: true, force: true });
    else await sleep(1000);
  }
}

function usedPorts() {
  const used = new Set<number>();
  for (const app of readdirSync(join(root, 'apps')))
    for (const file of ['vite.config.mts', '.env.example']) {
      const path = join(root, 'apps', app, file);
      if (!existsSync(path)) continue;
      for (const match of readFileSync(path, 'utf8').matchAll(/(?:port\s*:\s*|PORT=|127\.0\.0\.1:)(\d+)\b/g))
        used.add(Number(match[1]));
    }
  return used;
}

const bindable = (port: number) =>
  new Promise<boolean>((done) => {
    const server = createServer()
      .once('error', () => done(false))
      .listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });

async function freePorts() {
  const used = usedPorts();
  const ports: number[] = [];
  for (let port = 4500; ports.length < 2 && port < 65535; port++)
    if (!used.has(port) && (await bindable(port))) ports.push(port);
  return ports;
}

function newId() {
  const characters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (;;) {
    const id = 'a' + Array.from({ length: 7 }, () => characters[Math.floor(Math.random() * 36)]).join('');
    if (!existsSync(join(root, `apps/${id}-web`))) return id;
  }
}

async function prepare() {
  const release = await lock();
  try {
    for (const id of idsWith('preparing')) await discard(id);
    if (idsWith('spare').length) return;
    const admin = new Client({ connectionString: process.env.POSTGRES_ADMIN_URL ?? localAdminUrl });
    try {
      await admin.connect();
    } catch (e) {
      throw Error(`PostgreSQL is not reachable (npm run services:up, or set POSTGRES_ADMIN_URL): ${e}`);
    } finally {
      await admin.end().catch(() => undefined);
    }
    const id = newId();
    const [web, api] = await freePorts();
    writeFileSync(marker(id, 'preparing'), '');
    hideFromFoundation(id);
    run(
      [...nx, 'generate', '@application-foundation/scaffolding:product',
        `--name=${id}`, `--webPort=${web}`, `--apiPort=${api}`, '--interactive=false'],
      nxEnv(),
    );
    await provision(appEnv(id).values.DATABASE_URL);
    run([...nx, 'run', `${id}-api:api-generate`], nxEnv());
    run([...nx, 'run', `${id}-api:build`], nxEnv());
    createRepository(id, recordFoundation(id));
    await startInBackground(id);
    renameSync(marker(id, 'preparing'), marker(id, 'spare'));
    console.error(`Prepared ${id}.`);
  } finally {
    release();
  }
}

function claim() {
  for (const id of idsWith('spare'))
    try {
      unlinkSync(marker(id, 'spare'));
      return id;
    } catch {
      // Another caller claimed it first.
    }
  return undefined;
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function create(title?: string) {
  let prepared = false;
  let id = claim();
  while (!id) {
    console.error('No prepared application is ready; preparing one now.');
    prepared = true;
    await prepare();
    id = claim();
  }
  const started = await start(id, true);
  if (started) console.error(`${id} was not running; started its servers.`);
  const name = title?.trim() || id;
  const index = join(root, `apps/${id}-web/index.html`);
  writeFileSync(
    index,
    readFileSync(index, 'utf8').replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(name)}</title>`),
  );
  save(id, `Created: ${name}`);
  detached([...tool, 'prepare'], join(state, 'prepare.log'));
  const { web, api } = appEnv(id);
  console.log(JSON.stringify({ id, title: name, web, api, prepared, started }, null, 2));
}

async function main() {
  const [command, id, ...rest] = process.argv.slice(2);
  if (command === 'prepare') return prepare();
  if (command === 'create') return create([id, ...rest].filter(Boolean).join(' '));
  if (!id) throw Error('Usage: apps.ts prepare | create [title] | start <id> | stop <id> | save <id> [message]');
  if (command === 'start') return void (await start(id, false));
  if (command === 'stop') return stop(id);
  if (command === 'save') return save(id, rest.join(' ') || 'Saved');
  throw Error(`Unknown command ${command}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
