import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// Nx 23.2 pruning loses a nested content-type entry. npm repairs the dependency layout;
// this check prevents that repair from introducing unapproved package bytes.
// Usage: node tools/check-deployment-lock.mjs [pruned package directory]
const directory = process.argv[2] ?? 'dist/apps/app-api';
const root = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const deployment = JSON.parse(
  readFileSync(join(directory, 'package-lock.json'), 'utf8'),
);
const approved = new Set(
  Object.values(root.packages)
    .filter((p) => p.integrity)
    .map((p) => `${p.version}:${p.integrity}`),
);
for (const [path, pkg] of Object.entries(deployment.packages)) {
  if (!path || pkg.inBundle) continue;
  // Workspace libraries copied into the package are local source, not registry bytes;
  // their links must stay inside the package.
  if (pkg.link) {
    if (/^(\.\.|\/)/.test(pkg.resolved ?? ''))
      throw new Error(`Deployment link resolves outside the package: ${path}`);
    continue;
  }
  if (!path.includes('node_modules/')) continue;
  if (!pkg.integrity || !approved.has(`${pkg.version}:${pkg.integrity}`))
    throw new Error(
      `Deployment dependency is not in the workspace lock: ${path}`,
    );
}
console.log(
  'Deployment dependencies match approved workspace package versions and integrity.',
);
