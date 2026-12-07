import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { deprovision, provision } from './provision';

// Owns an application's local life in the monorepo: prepare, create, start, stop,
// save, push, sync, check, fork and remove. Creation is fast because the slow work
// (generation, database, API build, first start) happens ahead of time on prepared
// spares.
//
// An application is one directory, apps/<id>, holding its web app, API and
// libraries and an ordinary Git repository of its own. The monorepo's Git hides
// the directory. A created application is a directory under apps/ that holds .git.
//
// Other state is files under .apps/ and the answers of running servers:
//   .apps/<id>.preparing  an application being prepared
//   .apps/<id>.spare      a prepared application nobody has claimed
//   .apps/<id>.pid        the process groups of a running application's servers
//   .apps/<id>.log        the output of an application started in the background
//   .apps/prepare.lock/   held while a preparation runs (holds the holder's pid)
//   .apps/prepare.log     background preparation output
// There is no registry, gateway or supervising service.
//
// Commands that answer with data print one JSON value on standard output; progress
// and the output of the commands they run go to standard error. The environment
// supplies POSTGRES_ADMIN_URL, APP_PORTS (<first>-<last>) and APP_SPARES.
//
// Usage: apps.ts prepare | create [title] | start <id> [--background] | stop <id>...
//   | save <id> [message] [--local] | push [id...] | sync <id> | check <id>
//   | fork <id> <commit> [title] | remove <id>

const root = process.cwd();
const state = join(root, '.apps');
const nx = ['node_modules/nx/dist/bin/nx.js'];
const tool = ['node_modules/tsx/dist/cli.mjs', '--tsconfig', 'tsconfig.base.json', 'tools/apps.ts'];
const localAdminUrl = 'postgresql://foundation:local-development-only@127.0.0.1:5440/postgres';
const adminUrl = () => process.env.POSTGRES_ADMIN_URL ?? localAdminUrl;

const appDir = (id: string) => join(root, 'apps', id);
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

// Git inside an application's own repository.
const inApp = (id: string, args: string[]) => git(['-C', `apps/${id}`, ...args]);
const tryInApp = (id: string, args: string[]) =>
  spawnSync('git', ['-C', `apps/${id}`, ...args], { cwd: root, encoding: 'utf8' });

const nxEnv = () => ({ ...process.env, NX_SKIP_NATIVE_FILE_CACHE: 'true' });

// The application's environment example is its configuration; its processes never
// receive the admin connection.
function appEnv(id: string) {
  const file = `apps/${id}/api/.env.example`;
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
  mkdirSync(state, { recursive: true });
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
    ['node_modules/vite/bin/vite.js', '--config', `apps/${id}/web/vite.config.mts`, '--strictPort'],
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
  if (!existsSync(join(appDir(id), 'api/.env.example')))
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
// application (its build output or its directory), so a recycled pid is never
// signalled.
function stop(id: string) {
  const file = marker(id, 'pid');
  const pids = existsSync(file) ? readFileSync(file, 'utf8').split('\n').map(Number) : [];
  rmSync(file, { force: true });
  let stopped = false;
  for (const pid of pids.filter(Number.isInteger)) {
    const command = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).stdout;
    if (!command.includes(`${id}-`) && !command.includes(`apps/${id}/`)) continue;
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

const excludeLine = (id: string) => `/apps/${id}/`;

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
  appendFileSync(file, `${excludeLine(id)}\n`);
}

// Where a build outside staging fetches the shared revision from: the monorepo's
// origin, or without one this monorepo itself on this machine.
function foundationRepository() {
  const origin = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' });
  return origin.status === 0 ? origin.stdout.trim() : root;
}

function foundationRevision() {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  return head.status === 0 ? head.stdout.trim() : 'unknown';
}

// The pin: which shared revision the application's files run against and where
// it sits in that tree.
function recordFoundation(id: string) {
  const commit = foundationRevision();
  writeFileSync(
    join(appDir(id), 'foundation.json'),
    JSON.stringify({ app: id, repository: foundationRepository(), commit }, null, 2) + '\n',
  );
  return commit;
}

function createRepository(id: string, revision: string) {
  git(['init', '-q', '-b', 'main', `apps/${id}`]);
  inApp(id, ['add', '-A']);
  inApp(id, ['commit', '--no-gpg-sign', '-q', '-m', `Prepared from Application Foundation ${revision}`]);
}

// Applications with a repository of their own, prepared spares included.
function createdApps() {
  return readdirSync(join(root, 'apps')).filter((id) => existsSync(join(appDir(id), '.git')));
}

function requireRepository(id: string) {
  if (!existsSync(join(appDir(id), '.git')))
    throw Error(`${id} has no repository of its own; only applications made with app:create have one`);
}

const staged = (args: string[]) => spawnSync('git', [...args, 'diff', '--cached', '--quiet'], { cwd: root }).status !== 0;

// Records a change: shared files first, so the application's pin names a revision
// that holds what it ran against; then the application; then every other
// application's pin when the shared revision moved.
function save(id: string, message: string, options: { local?: boolean } = {}) {
  requireRepository(id);
  let shared: string | null = null;
  if (git(['status', '--porcelain'])) {
    git(['add', '-A']);
    git(['commit', '--no-gpg-sign', '-q', '-m', `Shared: ${message} (${id})`]);
    shared = foundationRevision();
  }
  recordFoundation(id);
  inApp(id, ['add', '-A']);
  let commit: string | null = null;
  if (staged(['-C', `apps/${id}`])) {
    inApp(id, ['commit', '--no-gpg-sign', '-q', '-m', message]);
    commit = inApp(id, ['rev-parse', 'HEAD']);
  }
  const pinned: string[] = [];
  if (shared)
    for (const other of createdApps().filter((a) => a !== id)) {
      recordFoundation(other);
      inApp(other, ['add', 'foundation.json']);
      if (!staged(['-C', `apps/${other}`])) continue;
      inApp(other, ['commit', '--no-gpg-sign', '-q', '-m', `Shared layer ${shared.slice(0, 7)}`]);
      pinned.push(other);
    }
  console.error(`Saved ${id}.`);
  return { id, commit, shared, pinned, sync: options.local ? undefined : sync(id) };
}

const hasOrigin = (id: string) => inApp(id, ['remote']).split('\n').includes('origin');
const firstLine = (text: string) => text.trim().split('\n')[0] ?? '';

// Commits the remote has that this repository lacks, after a fetch; 0 when the
// remote has no such branch yet.
function incoming(id: string) {
  const branch = inApp(id, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const remote = `origin/${branch}`;
  if (tryInApp(id, ['rev-parse', '--verify', '-q', remote]).status !== 0) return { remote, count: 0 };
  return { remote, count: Number(inApp(id, ['rev-list', '--count', `HEAD..${remote}`])) };
}

type PushState = { id: string; state: 'no-remote' | 'pushed' | 'behind' | 'failed'; reason?: string };

// Never changes working files.
function pushOne(id: string): PushState {
  if (!hasOrigin(id)) return { id, state: 'no-remote' };
  const fetched = tryInApp(id, ['fetch', '-q', 'origin']);
  if (fetched.status !== 0) return { id, state: 'failed', reason: firstLine(fetched.stderr) };
  if (incoming(id).count) return { id, state: 'behind' };
  const pushed = tryInApp(id, ['push', '-q', 'origin', 'HEAD']);
  return pushed.status === 0 ? { id, state: 'pushed' } : { id, state: 'failed', reason: firstLine(pushed.stderr) };
}

function pushShared(): PushState | null {
  const origin = spawnSync('git', ['remote'], { cwd: root, encoding: 'utf8' }).stdout.split('\n');
  if (!origin.includes('origin')) return null;
  const pushed = spawnSync('git', ['push', '-q', 'origin', 'HEAD'], { cwd: root, encoding: 'utf8' });
  return pushed.status === 0
    ? { id: '.', state: 'pushed' }
    : { id: '.', state: 'failed', reason: firstLine(pushed.stderr) };
}

// Pushes the named applications, or every created application with a remote, then
// the monorepo's shared commits when it has an origin.
function push(ids: string[]) {
  const apps = (ids.length ? ids : createdApps().filter(hasOrigin)).map((id) => {
    requireRepository(id);
    return pushOne(id);
  });
  return { apps, shared: pushShared() };
}

// Takes the remote's commits in, then pushes. A merge that conflicts is aborted so
// the working files stay as they were, and the conflicted files are reported.
function sync(id: string) {
  requireRepository(id);
  const result = (state: string, extra: { integrated?: string; files?: string[]; reason?: string } = {}) => ({
    id,
    state,
    integrated: extra.integrated ?? null,
    files: extra.files ?? [],
    reason: extra.reason ?? null,
  });
  if (!hasOrigin(id)) return result('no-remote');
  const fetched = tryInApp(id, ['fetch', '-q', 'origin']);
  if (fetched.status !== 0) return result('failed', { reason: firstLine(fetched.stderr) });
  const { remote, count } = incoming(id);
  let integrated: string | undefined;
  if (count) {
    if (inApp(id, ['status', '--porcelain']))
      return result('failed', { reason: 'The application has uncommitted changes; save them first.' });
    const merged = tryInApp(id, ['merge', '--no-edit', '--no-gpg-sign', remote]);
    if (merged.status !== 0) {
      const files = inApp(id, ['diff', '--name-only', '--diff-filter=U']).split('\n').filter(Boolean);
      tryInApp(id, ['merge', '--abort']);
      return files.length
        ? result('conflict', { files, reason: `Conflicts in ${files.join(', ')}` })
        : result('failed', { reason: firstLine(merged.stderr) });
    }
    integrated = inApp(id, ['rev-parse', 'HEAD']);
  }
  const pushed = pushOne(id);
  pushShared();
  return result(pushed.state === 'pushed' ? 'pushed' : pushed.state, { integrated, reason: pushed.reason });
}

function idsWith(kind: string) {
  if (!existsSync(state)) return [];
  return readdirSync(state)
    .filter((f) => f.endsWith(`.${kind}`))
    .map((f) => f.slice(0, -kind.length - 1));
}

// Removes everything an application has: servers, role and database, files, its
// repository, its build output and its line in the foundation's excludes file. The
// role and database go first, so an unreachable server leaves the files for the
// next attempt.
async function discard(id: string) {
  stop(id);
  if (existsSync(join(appDir(id), 'api/.env.example'))) await deprovision(appEnv(id).values.DATABASE_URL);
  const excludes = excludesFile();
  if (excludes && existsSync(excludes))
    writeFileSync(
      excludes,
      readFileSync(excludes, 'utf8').split('\n').filter((line) => line !== excludeLine(id)).join('\n'),
    );
  rmSync(appDir(id), { recursive: true, force: true });
  for (const kind of ['api', 'web']) rmSync(join(root, `dist/apps/${id}-${kind}`), { recursive: true, force: true });
  for (const kind of ['preparing', 'spare', 'pid', 'log']) rmSync(marker(id, kind), { force: true });
}

async function remove(id: string) {
  requireRepository(id);
  await discard(id);
  console.error(`Removed ${id}.`);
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

const portPattern = /(port\s*:\s*|PORT=|127\.0\.0\.1:)(\d+)\b/g;

// Ports configured for other applications: shared applications directly under
// apps/<name>, and created and generated ones under apps/<name>/{web,api}.
function usedPorts() {
  const used = new Set<number>();
  for (const app of readdirSync(join(root, 'apps')))
    for (const file of ['vite.config.mts', '.env.example', 'web/vite.config.mts', 'api/.env.example']) {
      const path = join(root, 'apps', app, file);
      if (!existsSync(path)) continue;
      for (const match of readFileSync(path, 'utf8').matchAll(portPattern)) used.add(Number(match[2]));
    }
  return used;
}

const bindable = (port: number) =>
  new Promise<boolean>((done) => {
    const server = createServer()
      .once('error', () => done(false))
      .listen(port, '127.0.0.1', () => server.close(() => done(true)));
  });

// Searches only this monorepo's APP_PORTS range, so monorepos on one machine with
// disjoint ranges never share a port, running or stopped.
async function freePorts() {
  const range = process.env.APP_PORTS ?? '4500-65535';
  const [first, last] = range.split('-').map(Number);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first > last)
    throw Error(`APP_PORTS must be <first>-<last>, not ${range}`);
  const used = usedPorts();
  const ports: number[] = [];
  for (let port = first; ports.length < 2 && port <= last; port++)
    if (!used.has(port) && (await bindable(port))) ports.push(port);
  if (ports.length < 2) throw Error(`No two free ports in ${range}`);
  return ports;
}

// An identifier free in this monorepo and on the database server, where every
// monorepo's roles are visible.
async function newId(admin: Client) {
  const characters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (;;) {
    const id = 'a' + Array.from({ length: 7 }, () => characters[Math.floor(Math.random() * 36)]).join('');
    if (existsSync(appDir(id))) continue;
    if ((await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [id])).rowCount) continue;
    return id;
  }
}

// A created application runs without the identity service and with its database on
// the admin connection's server. A product generated by name keeps both settings.
function configureCreated(id: string) {
  const file = join(appDir(id), 'api/.env.example');
  let text = readFileSync(file, 'utf8')
    .replace(
      /# IDENTITY_URL and PRODUCT_ID are needed[^\n]*\n# [^\n]*\n# [^\n]*\n/,
      '# Add IDENTITY_URL and PRODUCT_ID together when the application has accounts.\n',
    )
    .replace(/^(IDENTITY_URL|PRODUCT_ID)=.*\n/gm, '');
  if (process.env.POSTGRES_ADMIN_URL) {
    const host = new URL(process.env.POSTGRES_ADMIN_URL).host;
    text = text.replace(/^(DATABASE_URL=postgresql:\/\/[^@]+@)[^/]+/m, `$1${host}`);
  }
  writeFileSync(file, text);
}

// Keeps APP_SPARES (default 1) prepared, running applications.
async function prepare() {
  const spares = Number(process.env.APP_SPARES ?? 1);
  const release = await lock();
  try {
    for (const id of idsWith('preparing')) await discard(id);
    while (idsWith('spare').length < spares) await prepareOne();
  } finally {
    release();
  }
}

async function prepareOne() {
  const admin = new Client({ connectionString: adminUrl() });
  let id: string;
  try {
    await admin.connect();
  } catch (e) {
    await admin.end().catch(() => undefined);
    throw Error(`PostgreSQL is not reachable (npm run services:up, or set POSTGRES_ADMIN_URL): ${e}`);
  }
  try {
    id = await newId(admin);
  } finally {
    await admin.end().catch(() => undefined);
  }
  const [web, api] = await freePorts();
  mkdirSync(state, { recursive: true });
  writeFileSync(marker(id, 'preparing'), '');
  hideFromFoundation(id);
  run(
    [...nx, 'generate', '@application-foundation/scaffolding:product',
      `--name=${id}`, `--webPort=${web}`, `--apiPort=${api}`, '--interactive=false'],
    nxEnv(),
  );
  configureCreated(id);
  await provision(appEnv(id).values.DATABASE_URL);
  run([...nx, 'run', `${id}-api:api-generate`], nxEnv());
  run([...nx, 'run', `${id}-api:build`], nxEnv());
  createRepository(id, recordFoundation(id));
  await startInBackground(id);
  renameSync(marker(id, 'preparing'), marker(id, 'spare'));
  console.error(`Prepared ${id}.`);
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

// A prepared application, running, taken by this caller.
async function claimRunning() {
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
  return { id, prepared, started };
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function setTitle(id: string, name: string) {
  const index = join(appDir(id), 'web/index.html');
  writeFileSync(
    index,
    readFileSync(index, 'utf8').replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(name)}</title>`),
  );
}

async function create(title?: string) {
  const { id, prepared, started } = await claimRunning();
  const name = title?.trim() || id;
  setTitle(id, name);
  save(id, `Created: ${name}`, { local: true });
  detached([...tool, 'prepare'], join(state, 'prepare.log'));
  const { web, api } = appEnv(id);
  return { id, title: name, web, api, prepared, started };
}

function ports(id: string) {
  const web = Number(/port\s*:\s*(\d+)/.exec(readFileSync(join(appDir(id), 'web/vite.config.mts'), 'utf8'))?.[1]);
  return { web, api: Number(appEnv(id).values.PORT) };
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

// A new application with the files of <source> at <commit>, under its own id,
// ports and database, with a history of its own.
async function fork(source: string, commit: string, title?: string) {
  requireRepository(source);
  const from = ports(source);
  const { id, prepared, started } = await claimRunning();
  const to = ports(id);
  const scratch = mkdtempSync(join(tmpdir(), `fork-${id}-`));
  try {
    const archive = join(scratch, 'source.tar');
    const tree = join(scratch, 'tree');
    mkdirSync(tree);
    inApp(source, ['archive', '-o', archive, commit]);
    const extracted = spawnSync('tar', ['-xf', archive, '-C', tree], { encoding: 'utf8' });
    if (extracted.status !== 0) throw Error(`tar: ${extracted.stderr}`);
    const portMap = new Map([[from.web, to.web], [from.api, to.api]]);
    for (const file of filesUnder(tree)) {
      const content = readFileSync(file);
      if (!content.includes(0)) {
        const text = content
          .toString('utf8')
          .replaceAll(source, id)
          .replace(portPattern, (match, prefix: string, port: string) =>
            portMap.has(Number(port)) ? `${prefix}${portMap.get(Number(port))}` : match,
          );
        writeFileSync(file, text);
      }
      const renamed = join(tree, relative(tree, file).replaceAll(source, id));
      if (renamed !== file) {
        mkdirSync(resolve(renamed, '..'), { recursive: true });
        renameSync(file, renamed);
      }
    }
    for (const entry of readdirSync(appDir(id)))
      if (entry !== '.git') rmSync(join(appDir(id), entry), { recursive: true, force: true });
    cpSync(tree, appDir(id), { recursive: true });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const name = title?.trim() || id;
  setTitle(id, name);
  run([...nx, 'run', `${id}-api:api-generate`], nxEnv());
  run([...nx, 'run', `${id}-api:db-migrate`], appEnv(id).env);
  run([...nx, 'run', `${id}-api:build`], nxEnv());
  save(id, `Started from ${source} at ${commit.slice(0, 7)}`, { local: true });
  detached([...tool, 'prepare'], join(state, 'prepare.log'));
  const { web, api } = appEnv(id);
  return { id, title: name, web, api, prepared, started };
}

// Lints and typechecks the application's projects without running the targets
// they depend on, so the check writes no file, then applies the stylesheet rules.
function check(id: string) {
  requireRepository(id);
  const steps = [
    [...nx, 'run-many', '-t', 'lint', 'typecheck', `--projects=tag:scope:${id}`, '--exclude-task-dependencies'],
    ['node_modules/stylelint/bin/stylelint.mjs', `apps/${id}/**/*.css`],
  ];
  let failed = false;
  for (const step of steps) {
    const result = spawnSync(process.execPath, step, { cwd: root, env: nxEnv(), stdio: ['ignore', 'inherit', 'inherit'] });
    if (result.status !== 0) failed = true;
  }
  if (failed) process.exitCode = 1;
}

function lastLines(file: string, count: number) {
  return existsSync(file) ? readFileSync(file, 'utf8').trimEnd().split('\n').slice(-count).join('\n') : '';
}

const usage =
  'Usage: apps.ts prepare | create [title] | start <id> [--background] | stop <id>... | save <id> [message] [--local]' +
  ' | push [id...] | sync <id> | check <id> | fork <id> <commit> [title] | remove <id>';

const print = (value: unknown) => console.log(JSON.stringify(value, null, 2));

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const flags = new Set(args.filter((a) => a.startsWith('--')));
  const [id, ...rest] = args.filter((a) => !a.startsWith('--'));
  if (command === 'prepare') return prepare();
  if (command === 'create') return print(await create([id, ...rest].filter(Boolean).join(' ')));
  if (command === 'push') return print(push([id, ...rest].filter(Boolean)));
  if (!id) throw Error(usage);
  if (command === 'start') {
    if (!flags.has('--background')) return void (await start(id, false));
    try {
      await start(id, true);
    } catch (e) {
      console.error(lastLines(marker(id, 'log'), 20));
      throw e;
    }
    const { web, api } = appEnv(id);
    return print({ id, web, api });
  }
  if (command === 'stop') return [id, ...rest].forEach(stop);
  if (command === 'save') return print(save(id, rest.join(' ') || 'Saved', { local: flags.has('--local') }));
  if (command === 'sync') return print(sync(id));
  if (command === 'check') return check(id);
  if (command === 'remove') return remove(id);
  if (command === 'fork') {
    const [commit, ...title] = rest;
    if (!commit) throw Error(usage);
    return print(await fork(id, commit, title.join(' ')));
  }
  throw Error(`Unknown command ${command}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
