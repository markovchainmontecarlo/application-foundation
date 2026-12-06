/**
 * Module-specifier collection and classification shared by the architecture rules.
 *
 * Covered forms: static `import` (including `import type`), `export ... from`,
 * `export * from`, `import x = require()`, type-level `import('x')`, and
 * `import()`/`require()` whose specifier is a string literal or a template literal
 * without expressions. Any other `import()`/`require()` argument cannot be resolved
 * statically and is reported as unsupported rather than silently accepted.
 */

/**
 * @param {unknown} node
 * @returns {string | undefined}
 */
function literalSpecifier(node) {
  if (!node || typeof node !== 'object') return undefined;
  const value = /** @type {any} */ (node);
  if (value.type === 'Literal' && typeof value.value === 'string') {
    return value.value;
  }
  if (value.type === 'TemplateLiteral' && value.expressions.length === 0) {
    return value.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

/**
 * Creates ESLint listeners that report every module specifier in a file.
 *
 * @param {(source: string, node: any) => void} onSource
 * @param {(node: any) => void} onUnsupported
 */
export function moduleSourceListeners(onSource, onUnsupported) {
  /** @param {any} node */
  const fromSource = (node) => {
    if (node.source && typeof node.source.value === 'string') {
      onSource(node.source.value, node.source);
    }
  };
  /** @param {any} node @param {any} argument */
  const fromDynamic = (node, argument) => {
    const source = literalSpecifier(argument);
    if (source === undefined) onUnsupported(node);
    else onSource(source, argument);
  };
  return {
    ImportDeclaration: fromSource,
    ExportNamedDeclaration: fromSource,
    ExportAllDeclaration: fromSource,
    /** @param {any} node */
    ImportExpression(node) {
      fromDynamic(node, node.source);
    },
    /** @param {any} node */
    CallExpression(node) {
      if (node.callee.type === 'Identifier' && node.callee.name === 'require' && node.arguments.length > 0) {
        fromDynamic(node, node.arguments[0]);
      }
    },
    /** @param {any} node */
    TSImportEqualsDeclaration(node) {
      if (node.moduleReference.type === 'TSExternalModuleReference') {
        fromDynamic(node, node.moduleReference.expression);
      }
    },
    /** @param {any} node */
    TSImportType(node) {
      fromDynamic(node, node.source);
    },
  };
}

/**
 * @param {string} source
 * @param {string[]} packages
 */
function isPackage(source, packages) {
  return packages.some((name) => source === name || source.startsWith(`${name}/`));
}

/**
 * Import categories that the architecture refuses at specific seams. Workspace
 * project edges (scope, platform, domain-to-non-domain) are refused by native Nx
 * tag constraints; these categories cover what tags cannot express: generated
 * transport inside a same-scope frontend project, external packages and Node
 * built-ins.
 *
 * @type {Record<string, { label: string, test: (source: string) => boolean }>}
 */
export const CATEGORIES = {
  generatedTransport: {
    label: 'generated API transport',
    test: (source) =>
      /^@application-foundation\/api-client\/[\w-]+(\/|$)/.test(source) ||
      /(^|\/)generated(\/|$)/.test(source) ||
      /(^|\/)schema\.d(\.ts)?$/.test(source) ||
      /(^|\/)openapi\.json$/.test(source),
  },
  httpClient: {
    label: 'an HTTP client',
    test: (source) =>
      isPackage(source, ['openapi-fetch', 'axios', 'ky']) ||
      ['http', 'https', 'http2', 'node:http', 'node:https', 'node:http2'].includes(source),
  },
  backendFramework: {
    label: 'backend framework or DTO validation',
    test: (source) =>
      source.startsWith('@nestjs/') || isPackage(source, ['express', 'class-validator', 'class-transformer']),
  },
  persistence: {
    label: 'persistence/ORM',
    test: (source) => isPackage(source, ['drizzle-orm', 'drizzle-kit', 'pg']),
  },
  uiFramework: {
    label: 'UI framework or browser state',
    test: (source) =>
      isPackage(source, ['react', 'react-dom', 'react-router', 'react-router-dom', 'react-hook-form']) ||
      source.startsWith('@tanstack/') ||
      source.startsWith('@base-ui/'),
  },
  mailPaymentProvider: {
    label: 'mail/payment provider',
    test: (source) => isPackage(source, ['stripe', 'nodemailer']),
  },
  providerIntegration: {
    label: 'provider integration',
    test: (source) => isPackage(source, ['better-auth', 'stripe', 'nodemailer']),
  },
};

/**
 * @param {string} source
 * @param {string[]} categoryIds
 * @returns {string | undefined} label of the first matching category
 */
export function refusedCategory(source, categoryIds) {
  for (const id of categoryIds) {
    const category = CATEGORIES[id];
    if (category && category.test(source)) return category.label;
  }
  return undefined;
}

/** Categories framework-free code (pure domain and backend application layers) refuses. */
export const FRAMEWORK_FREE = [
  'uiFramework',
  'backendFramework',
  'generatedTransport',
  'httpClient',
  'persistence',
  'providerIntegration',
];
