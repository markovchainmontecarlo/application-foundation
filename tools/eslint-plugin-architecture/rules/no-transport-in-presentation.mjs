import { moduleSourceListeners, refusedCategory } from '../module-sources.mjs';

const REFUSED = ['generatedTransport', 'httpClient', 'backendFramework', 'persistence'];
const NETWORK_GLOBALS = new Set(['fetch', 'XMLHttpRequest']);
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);

/**
 * Presentation modules (files that render JSX) consume UI-owned models, hooks and
 * callbacks. Transport adaptation belongs to product data access; backend DTOs and
 * persistence belong to the API. Direct network calls through the global `fetch` or
 * `XMLHttpRequest` (including `window.`/`globalThis.`/`self.` access) are refused
 * for the same reason. Files without JSX are not presentation modules and are not
 * reported.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Refuse generated API transport, HTTP clients, global network calls, backend frameworks and persistence in JSX presentation modules',
    },
    schema: [],
    messages: {
      refused:
        'Presentation (JSX) modules cannot import "{{source}}" ({{category}}). Use UI-owned models and hooks from the product data-access library instead.',
      network:
        'Presentation (JSX) modules cannot call the global "{{name}}". Perform requests in the product data-access library (through its generated API client) and render the UI-owned result.',
      unsupported:
        'Non-literal module specifier cannot be checked against the presentation transport boundary. Use a string-literal specifier.',
    },
  },
  create(context) {
    /** @type {Array<{ node: any, messageId: 'refused' | 'unsupported' | 'network', data?: Record<string, string> }>} */
    const findings = [];
    let rendersJsx = false;
    const markJsx = () => {
      rendersJsx = true;
    };
    return {
      ...moduleSourceListeners(
        (source, node) => {
          const category = refusedCategory(source, REFUSED);
          if (category) findings.push({ node, messageId: 'refused', data: { source, category } });
        },
        (node) => findings.push({ node, messageId: 'unsupported' }),
      ),
      JSXElement: markJsx,
      JSXFragment: markJsx,
      'Program:exit'() {
        if (!rendersJsx) return;
        const { globalScope } = context.sourceCode.scopeManager;
        // Unresolved references plus references to configured (implicit) globals.
        const globalReferences = [
          ...globalScope.through,
          ...globalScope.variables.filter((variable) => variable.defs.length === 0).flatMap((variable) => variable.references),
        ];
        for (const { identifier } of globalReferences) {
          const member = identifier.parent?.type === 'MemberExpression' && identifier.parent.object === identifier ? identifier.parent : undefined;
          const property = member
            ? !member.computed && member.property.type === 'Identifier'
              ? member.property.name
              : member.computed && member.property.type === 'Literal' && typeof member.property.value === 'string'
                ? member.property.value
                : ''
            : '';
          if (NETWORK_GLOBALS.has(identifier.name))
            findings.push({ node: identifier, messageId: 'network', data: { name: identifier.name } });
          else if (GLOBAL_OBJECTS.has(identifier.name) && NETWORK_GLOBALS.has(property))
            findings.push({ node: member, messageId: 'network', data: { name: property } });
        }
        findings.sort((left, right) => left.node.range[0] - right.node.range[0]);
        for (const finding of findings) context.report(finding);
      },
    };
  },
};
