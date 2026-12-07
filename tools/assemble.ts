import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Assembles a build tree for one application from its own repository: the shared
// foundation at the revision the application names in foundation.json, with the
// application checked out at apps/<app>. It installs and builds nothing; run
// `npm ci` and the Dockerfiles or Nx targets with APP=<app> in the result.
//
// Usage: assemble.ts <application repository path or URL> <commit> <empty destination>
//          [--foundation <path or URL>]

function git(args: string[], cwd?: string) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw Error(`git ${args.join(' ')}: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function main() {
  const args = process.argv.slice(2);
  const option = args.indexOf('--foundation');
  const override = option >= 0 ? args.splice(option, 2)[1] : undefined;
  const [repository, commit, destination] = args;
  if (!repository || !commit || !destination)
    throw Error('Usage: assemble.ts <application repository> <commit> <empty destination> [--foundation <path or URL>]');
  const target = resolve(destination);
  if (existsSync(target) && readdirSync(target).length) throw Error(`${target} is not empty`);
  const app = join(target, '.app');
  git(['clone', '-q', '--no-checkout', repository, app]);
  const pin = JSON.parse(git(['show', `${commit}:foundation.json`], app)) as {
    app: string;
    repository: string | null;
    commit: string;
  };
  const foundation = override ?? pin.repository;
  if (!foundation)
    throw Error('foundation.json names no repository for the shared foundation; pass --foundation <path or URL>');
  const shared = join(target, 'foundation');
  git(['clone', '-q', '--no-checkout', foundation, shared]);
  git(['checkout', '-q', pin.commit], shared);
  const appDir = join(shared, 'apps', pin.app);
  git(['clone', '-q', '--no-checkout', app, appDir]);
  git(['checkout', '-q', commit], appDir);
  rmSync(app, { recursive: true, force: true });
  console.log(JSON.stringify({ tree: shared, app: pin.app, foundation: pin.commit }, null, 2));
}

try {
  main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
