/**
 * Derives the repository Dependency Cruiser configuration from native Nx project metadata.
 *
 * The file graph complements the ESLint and Nx checks, which see one import or one
 * project edge at a time: browser reachability, build-output imports and runtime cycles
 * need the transitive file graph. Participating roots come from the same `policy.mjs`
 * derivation the ESLint configuration uses, so a generated product participates as soon
 * as Nx discovers its project. This module is repository configuration, not part of the
 * portable package exports.
 */
import { builtinModules } from 'node:module';
import devkit from '@nx/devkit';
import { derivePolicy, projectsFromGraph } from './policy.mjs';

const MISSING_GRAPH_HINT = 'Run the graph check through Nx (npm run lint) so the graph is computed first.';

/**
 * Packages whose runtime belongs on a server, matched by their resolved location under
 * node_modules. Package internals are not traversed, so each entry names the package (or
 * server-only entrypoint) a browser source would reach directly.
 * - `@nestjs/*`, `express`: HTTP server frameworks.
 * - `pg`, `drizzle-orm/node-postgres`: PostgreSQL drivers that open TCP connections.
 * - `nodemailer`: SMTP transport.
 * - `dotenv`: reads process environment files from disk.
 * - `stripe`: secret-key server SDK; browsers use Stripe.js instead.
 * - `better-auth` root, `/plugins` and `/node`: the auth server, server plugins and Node
 *   integration. `better-auth/react`, `better-auth/client` and `better-auth/client/plugins`
 *   resolve under `dist/client/` and stay permitted.
 */
const SERVER_ONLY_PACKAGES = [
  '@nestjs/[^/]+/',
  'express/',
  'pg/',
  'drizzle-orm/node-postgres/',
  'nodemailer/',
  'dotenv/',
  'stripe/',
  'better-auth/dist/(index|plugins/index|integrations/node)\\.mjs$',
];

/**
 * Node reserves `node:` for built-ins, including prefix-only modules omitted from
 * builtinModules. The list covers bare names, including internal Node modules.
 */
const NODE_BUILTINS = `^(node:|(${builtinModules
  .map((name) => name.replace(/[/]/g, '\\/'))
  .join('|')})$)`;

/** Build tooling and tests in frontend projects run in Node, not in the browser bundle. */
const NODE_TOOLING_FILES = [
  '\\.(spec|test)\\.[cm]?[jt]sx?$',
  '(^|/)[^/]+\\.config\\.[cm]?[jt]s$',
  '(^|/)(e2e|test-setup)(/|\\.)',
];

/** Workspace build and cache output; source must never import these. */
const BUILD_OUTPUT = '(^|/)(dist|out-tsc|\\.nx)/';

/**
 * Specifiers the bundler owns rather than the module graph: stylesheets, Vite query
 * suffixes and virtual modules. They are reported only when unresolved.
 */
const BUNDLER_SPECIFIERS = ['\\.css$', '\\?(url|raw|inline|worker)$', '^virtual:'];

/**
 * @param {string[]} roots
 */
function rootsPattern(roots) {
  return `^(${roots.map((root) => root.replace(/[.+^${}()|[\]\\]/g, '\\$&')).join('|')})/`;
}

/**
 * @param {{ graph?: Parameters<typeof projectsFromGraph>[0] }} [options]
 * @returns {import('dependency-cruiser').IConfiguration}
 */
export function dependencyCruiserConfig(options = {}) {
  let projects;
  try {
    projects = projectsFromGraph(options.graph ?? devkit.readCachedProjectGraph());
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`the native Nx project graph is unavailable (${message.trim().split('\n')[0]}). ${MISSING_GRAPH_HINT}`);
  }
  const policy = derivePolicy(projects);
  const participating = rootsPattern(projects.map((project) => project.root));

  /** @type {import('dependency-cruiser').IForbiddenRuleType[]} */
  const forbidden = [
    {
      name: 'no-runtime-cycles',
      severity: 'error',
      comment:
        'Runtime import cycle (module-boundaries spec). Move the shared declaration into a module both sides import, invert the dependency, or use `import type` when only types cross back.',
      from: { path: participating },
      to: { circular: true },
    },
    {
      name: 'no-build-output-import',
      severity: 'error',
      comment:
        'Source imports a workspace build output (module-boundaries spec). Import the project through its @application-foundation/* alias or a relative source path instead.',
      from: { path: participating },
      to: { path: BUILD_OUTPUT, pathNot: '(^|/)node_modules/' },
    },
    {
      name: 'no-unresolvable-dependency',
      severity: 'error',
      comment:
        'Dependency cannot be resolved, so the graph checks cannot see past it (verification spec). Fix the specifier, add the tsconfig.base.json path alias or install the package.',
      from: { path: participating },
      to: { couldNotResolve: true, pathNot: BUNDLER_SPECIFIERS },
    },
  ];
  if (policy.frontendRoots.length > 0) {
    forbidden.unshift({
      name: 'browser-no-server-runtime',
      severity: 'error',
      comment:
        'Browser source reaches a Node built-in or server-only package at runtime (module-boundaries spec). Keep the server code in a platform:backend project and reach it over HTTP, use a browser entrypoint (for example better-auth/react), or use `import type` when only types are needed.',
      from: { path: rootsPattern(policy.frontendRoots), pathNot: NODE_TOOLING_FILES },
      to: {
        path: [NODE_BUILTINS, `(^|/)node_modules/(${SERVER_ONLY_PACKAGES.join('|')})`],
        reachable: true,
      },
    });
  }

  return {
    forbidden,
    options: {
      // Build output and installed packages are leaves: edges into them stay visible to
      // the rules above, their internals are not traversed.
      doNotFollow: { path: [`(^|/)node_modules/`, BUILD_OUTPUT, '^tmp/'] },
      // The seeded fixtures contain deliberate violations; their spec cruises them directly.
      exclude: { path: '^tools/eslint-plugin-architecture/fixtures/' },
      // The graph holds runtime edges only: TypeScript elides `import type` and type-only
      // uses, so type-only cycles and type-only server imports are not violations.
      tsPreCompilationDeps: false,
      tsConfig: { fileName: 'tsconfig.base.json' },
      // Runtime conditions only: a `types` condition listed before `default` in a
      // package's exports would resolve to declarations instead of the executed entry.
      enhancedResolveOptions: {
        exportsFields: ['exports'],
        conditionNames: ['import', 'browser', 'require', 'default'],
        extensions: ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.json'],
        mainFields: ['module', 'main'],
      },
      skipAnalysisNotInRules: true,
    },
  };
}
