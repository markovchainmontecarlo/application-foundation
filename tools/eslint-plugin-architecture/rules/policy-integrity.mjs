/**
 * Reports a file whose architecture policy could not be derived, so missing native
 * metadata fails lint instead of silently weakening the boundary policy.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Fail files whose architecture policy cannot be derived from native Nx metadata',
    },
    schema: [
      {
        type: 'object',
        properties: { reason: { type: 'string' } },
        required: ['reason'],
        additionalProperties: false,
      },
    ],
    messages: {
      underivable: 'Architecture policy cannot be enforced: {{reason}}',
    },
  },
  create(context) {
    const { reason } = /** @type {{ reason: string }} */ (context.options[0]);
    return {
      Program(node) {
        context.report({ node, messageId: 'underivable', data: { reason } });
      },
    };
  },
};
