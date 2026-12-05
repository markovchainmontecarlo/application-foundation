import { FRAMEWORK_FREE, moduleSourceListeners, refusedCategory } from '../module-sources.mjs';

export const BACKEND_LAYERS = ['transport', 'application', 'domain', 'infrastructure', 'composition'];

/** External package categories each layer refuses, with the owner to use instead. */
const LAYER_POLICY = {
  transport: {
    refused: ['persistence', 'uiFramework', 'generatedTransport', 'mailPaymentProvider'],
    remedy:
      'Transport adapts HTTP and delegates to application use cases; move database and mail/payment provider access into the infrastructure layer behind an application-owned port',
  },
  application: {
    refused: FRAMEWORK_FREE,
    remedy:
      'Keep HTTP and framework code in transport, and reach databases, mail or providers through an application-owned port implemented in infrastructure and bound in composition',
  },
  domain: {
    refused: FRAMEWORK_FREE,
    remedy: 'Domain rules stay framework-free; keep framework, persistence and provider code in outer layers',
  },
};

/**
 * @param {string} filename
 * @returns {{ layer?: string, entry: boolean }}
 */
function layerOf(filename) {
  const parts = filename.split(/[\\/]/);
  const src = parts.lastIndexOf('src');
  if (src === -1) return { layer: parts.find((part) => BACKEND_LAYERS.includes(part)), entry: false };
  const next = parts[src + 1];
  if (BACKEND_LAYERS.includes(next)) return { layer: next, entry: false };
  return { entry: parts.length === src + 2 && /^index\.[cm]?[jt]s$/.test(next) };
}

/**
 * Backend product libraries separate HTTP transport, application use cases,
 * optional framework-free domain rules, infrastructure adapters and composition.
 * The layer is the first directory below `src/`. This rule refuses external
 * packages that a layer must not use, Nest controllers outside `transport/`, and
 * backend source outside any layer (other than the public `src/index.ts`).
 * Relative edges between layers are refused by `import/no-restricted-paths`.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Refuse backend layer dependencies that cross transport/application/domain/infrastructure ownership',
    },
    schema: [],
    messages: {
      refused: 'Backend {{layer}} code cannot import "{{source}}" ({{category}}). {{remedy}}.',
      controller:
        'Nest controllers belong in the transport/ layer, which adapts HTTP requests and delegates to application use cases.',
      unlayered:
        'Backend source belongs in src/transport, src/application, src/domain, src/infrastructure or src/composition so its dependency direction is checked; only the public src/index.ts sits outside a layer.',
      unsupported:
        'Non-literal module specifier cannot be checked against the backend layer boundary. Use a string-literal specifier.',
    },
  },
  create(context) {
    const { layer, entry } = layerOf(context.filename);
    const policy = layer ? LAYER_POLICY[layer] : undefined;
    /** @type {Set<string>} */
    const controllerNames = new Set();
    return {
      Program(node) {
        if (!layer && !entry) context.report({ node, messageId: 'unlayered' });
      },
      ...(policy
        ? moduleSourceListeners(
            (source, node) => {
              const category = refusedCategory(source, policy.refused);
              if (category)
                context.report({ node, messageId: 'refused', data: { layer, source, category, remedy: policy.remedy } });
            },
            (node) => context.report({ node, messageId: 'unsupported' }),
          )
        : {}),
      /** @param {any} node */
      'ImportDeclaration[source.value="@nestjs/common"] > ImportSpecifier'(node) {
        const imported = node.imported.type === 'Identifier' ? node.imported.name : node.imported.value;
        if (imported === 'Controller') controllerNames.add(node.local.name);
      },
      /** @param {any} node */
      Decorator(node) {
        if (layer === 'transport') return;
        const expression = node.expression.type === 'CallExpression' ? node.expression.callee : node.expression;
        if (expression.type === 'Identifier' && controllerNames.has(expression.name))
          context.report({ node, messageId: 'controller' });
      },
    };
  },
};
