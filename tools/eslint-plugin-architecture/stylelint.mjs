import { basename, extname } from 'node:path';
import stylelint from 'stylelint';
import { rawColorClasses, rawColors } from './colors.mjs';

const {
  createPlugin,
  utils: { report, ruleMessages, validateOptions },
} = stylelint;

export const ruleName = 'architecture/color-ownership';

const messages = ruleMessages(ruleName, {
  raw: (/** @type {string} */ color, /** @type {string} */ property, /** @type {string | undefined} */ prefix) =>
    prefix
      ? `Raw color "${color}" in "${property}" bypasses the theme tokens. In this theme stylesheet only primitive declarations named --${prefix}-* may hold raw colors; map semantic roles and selectors to them with var().`
      : `Raw color "${color}" in "${property}" bypasses the theme tokens. Declare it once as a product-qualified primitive (--<product>-<name>) in the product theme stylesheet (src/styles.css) and reference it through a semantic role or var().`,
  apply: (/** @type {string} */ token) =>
    `Utility "${token}" in @apply uses a raw or built-in palette color. Use a semantic utility backed by a primitive in the product theme stylesheet.`,
  unavailable: (/** @type {string} */ reason) => `Color ownership cannot be enforced: ${reason}`,
});

/**
 * Raw colors (hex, named, functional) are allowed only as primitive custom-property
 * declarations named `--<primitivePrefix>-*` in the stylesheet that owns the theme.
 * Every other declaration, including semantic and component roles and ordinary
 * selectors in the theme stylesheet itself, must reference primitives or roles.
 * `@apply` utilities are checked with the same palette/arbitrary-value rules as JSX.
 *
 * Secondary options: `primitivePrefix` marks a theme stylesheet; `primitivePrefixFromFile`
 * marks a skin stylesheet whose primitives are named after its file (`skins/reef.css`
 * owns `--reef-*`); `unavailable` fails every file with the given reason (used when the
 * policy cannot be derived).
 *
 * @type {import('stylelint').Rule<true, { primitivePrefix?: string, primitivePrefixFromFile?: boolean, unavailable?: string }>}
 */
const rule = (primary, secondary) => (root, result) => {
  const valid = validateOptions(
    result,
    ruleName,
    { actual: primary, possible: [true] },
    {
      actual: secondary,
      possible: {
        primitivePrefix: [(value) => typeof value === 'string'],
        primitivePrefixFromFile: [(value) => typeof value === 'boolean'],
        unavailable: [(value) => typeof value === 'string'],
      },
      optional: true,
    },
  );
  if (!valid) return;
  if (secondary?.unavailable) {
    report({ ruleName, result, node: root, message: messages.unavailable(secondary.unavailable) });
    return;
  }
  const file = root.source?.input.file;
  const prefix = secondary?.primitivePrefixFromFile && file
    ? basename(file, extname(file))
    : secondary?.primitivePrefix;
  root.walkDecls((declaration) => {
    const [color] = rawColors(declaration.value);
    if (!color || (prefix && declaration.prop.startsWith(`--${prefix}-`))) return;
    report({ ruleName, result, node: declaration, message: messages.raw(color, declaration.prop, prefix), word: color });
  });
  root.walkAtRules('apply', (atRule) => {
    for (const token of rawColorClasses(atRule.params))
      report({ ruleName, result, node: atRule, message: messages.apply(token), word: token });
  });
};
rule.ruleName = ruleName;
rule.messages = messages;

export default createPlugin(ruleName, rule);
