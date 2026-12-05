import { FRAMEWORK_FREE as REFUSED, moduleSourceListeners, refusedCategory } from '../module-sources.mjs';

/**
 * Pure domain code (projects tagged `type:domain`) owns business meaning only. It may
 * not depend on React, Nest, HTTP transport, persistence or provider SDKs. Workspace
 * project dependencies are refused separately by the native `type:domain` Nx tag
 * constraint.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Refuse framework, transport, persistence and provider-integration dependencies in pure domain code',
    },
    schema: [],
    messages: {
      refused:
        'Pure domain code cannot import "{{source}}" ({{category}}). Keep framework, transport, persistence and provider integration in the API or data-access layer.',
      unsupported:
        'Non-literal module specifier cannot be checked against the pure-domain boundary. Use a string-literal specifier.',
    },
  },
  create(context) {
    return moduleSourceListeners(
      (source, node) => {
        const category = refusedCategory(source, REFUSED);
        if (category) context.report({ node, messageId: 'refused', data: { source, category } });
      },
      (node) => context.report({ node, messageId: 'unsupported' }),
    );
  },
};
