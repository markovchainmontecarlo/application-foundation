import { moduleSourceListeners, refusedCategory } from '../module-sources.mjs';

const REFUSED = ['generatedTransport', 'httpClient', 'persistence'];
const QUERY_HOOKS = new Set([
  'useQuery',
  'useQueries',
  'useInfiniteQuery',
  'useSuspenseQuery',
  'useSuspenseQueries',
  'useSuspenseInfiniteQuery',
  'useMutation',
]);
const NEST_DECLARATIONS = new Set(['Controller', 'Injectable']);

/**
 * Applications compose: bootstrap, routes, providers, configuration, top-level
 * layout and Nest module wiring. This rule refuses the concrete constructs that move
 * product behavior into an app: generated transport, HTTP clients and persistence
 * imports, named TanStack Query hooks, and Nest `@Controller`/`@Injectable` classes.
 * Query client construction, `@Module` wiring, identity handler mounting and owned
 * shutdown remain permitted. Business logic expressed in other forms is review-owned.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Refuse transport, persistence, query hooks and Nest controllers/services in application composition source',
    },
    schema: [],
    messages: {
      refused:
        'Application source cannot import "{{source}}" ({{category}}). Applications compose; keep transport in the product data-access library and persistence in the product API infrastructure layer.',
      hook: 'Application source cannot call "{{name}}". Expose the query or mutation from the product data-access library and render it from a feature screen.',
      declaration:
        'Application source cannot declare a Nest @{{name}} class. Declare controllers in the product API library transport/ layer and use cases or adapters in application/ or infrastructure/; the app only imports modules.',
      unsupported:
        'Non-literal module specifier cannot be checked against the thin-application boundary. Use a string-literal specifier.',
    },
  },
  create(context) {
    /** @type {Map<string, string>} local name -> Nest export name */
    const nestImports = new Map();
    return {
      ...moduleSourceListeners(
        (source, node) => {
          const category = refusedCategory(source, REFUSED);
          if (category) context.report({ node, messageId: 'refused', data: { source, category } });
        },
        (node) => context.report({ node, messageId: 'unsupported' }),
      ),
      /** @param {any} node */
      'ImportDeclaration > ImportSpecifier'(node) {
        const source = node.parent.source.value;
        const imported = node.imported.type === 'Identifier' ? node.imported.name : node.imported.value;
        if (/^@tanstack\/react-query(\/|$)/.test(source) && QUERY_HOOKS.has(imported))
          context.report({ node, messageId: 'hook', data: { name: imported } });
        if (source === '@nestjs/common' && NEST_DECLARATIONS.has(imported)) nestImports.set(node.local.name, imported);
      },
      /** @param {any} node */
      Decorator(node) {
        const expression = node.expression.type === 'CallExpression' ? node.expression.callee : node.expression;
        const name = expression.type === 'Identifier' ? nestImports.get(expression.name) : undefined;
        if (name) context.report({ node, messageId: 'declaration', data: { name } });
      },
    };
  },
};
