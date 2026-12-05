import { rawColorClasses, rawColors } from '../colors.mjs';

/** Class-composition helpers whose string arguments are class lists. */
const CLASS_FUNCTIONS = new Set(['cn', 'clsx', 'classnames', 'classNames', 'cx', 'cva', 'tv', 'twMerge', 'twJoin']);

/**
 * Raw palette colors belong to primitive declarations in the product theme
 * stylesheet. JSX class lists (`className`, `class` and arguments of `cn`/`clsx`/
 * `cva`-style helpers) and inline `style` values must use semantic utilities or
 * `var()` references instead of hex, named, functional or built-in palette colors.
 * Non-literal values (for example a user's chosen color) are data, not authored
 * literals, and are not reported.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Refuse raw colors and built-in palette utilities in JSX class lists and inline styles',
    },
    schema: [],
    messages: {
      raw: 'Raw color "{{value}}" in {{where}} bypasses the theme tokens. Use a semantic utility (bg-primary, text-muted-foreground, …) or var() of a semantic role backed by a primitive in the product theme stylesheet (src/styles.css).',
    },
  },
  create(context) {
    const { sourceCode } = context;

    /** @param {any} node @returns {'class' | 'style' | undefined} */
    function usage(node) {
      let child = node;
      for (const ancestor of sourceCode.getAncestors(node).reverse()) {
        if (ancestor.type === 'Property' && ancestor.key === child) return undefined;
        if (ancestor.type === 'JSXAttribute') {
          const name = ancestor.name.type === 'JSXIdentifier' ? ancestor.name.name : '';
          if (name === 'className' || name === 'class') return 'class';
          return name === 'style' ? 'style' : undefined;
        }
        if (ancestor.type === 'CallExpression') {
          const callee = ancestor.callee.type === 'Identifier' ? ancestor.callee.name : undefined;
          if (callee && CLASS_FUNCTIONS.has(callee)) return 'class';
        }
        child = ancestor;
      }
      return undefined;
    }

    /** @param {any} node @param {string} text */
    function check(node, text) {
      const where = usage(node);
      if (!where) return;
      const [value] = where === 'class' ? rawColorClasses(text) : rawColors(text);
      if (value)
        context.report({
          node,
          messageId: 'raw',
          data: { value, where: where === 'class' ? 'a class list' : 'an inline style' },
        });
    }

    return {
      /** @param {any} node */
      Literal(node) {
        if (typeof node.value === 'string') check(node, node.value);
      },
      /** @param {any} node */
      TemplateLiteral(node) {
        check(node, node.quasis.map((quasi) => quasi.value.cooked ?? '').join(' '));
      },
    };
  },
};
