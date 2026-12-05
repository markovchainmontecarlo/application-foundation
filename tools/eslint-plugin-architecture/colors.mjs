/**
 * Raw color recognition shared by the ESLint class/style rule and the Stylelint
 * declaration rule, so CSS, JSX styles and Tailwind utilities apply one definition.
 *
 * A raw color is a hex literal, a CSS named color or a color function (`rgb()`,
 * `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color()`). Keywords
 * such as `transparent`, `currentColor` and `inherit`, `var()` references and
 * `color-mix()` of references are not raw colors. Quoted strings and `url()`
 * arguments are ignored so asset paths and font names are not mistaken for colors.
 */

/** CSS Color 4 named colors (https://www.w3.org/TR/css-color-4/#named-colors). */
const NAMED_COLORS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black',
  'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse',
  'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan',
  'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta',
  'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink',
  'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen',
  'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow',
  'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender',
  'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
  'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon',
  'lightseagreen', 'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue',
  'lightyellow', 'lime', 'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine',
  'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen', 'mediumslateblue',
  'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
  'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange',
  'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred',
  'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple',
  'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell',
  'sienna', 'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow', 'springgreen',
  'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen',
];

const RAW_COLOR = new RegExp(
  [
    '(?<![\\w-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\\w-])',
    '(?<![\\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(',
    `(?<![\\w-])(?:${NAMED_COLORS.join('|')})(?![\\w-])`,
  ].join('|'),
  'gi',
);

/** Removes quoted strings and url() arguments, which never carry theme colors. */
function withoutOpaqueText(value) {
  return value
    .replace(/url\((?:[^()'"]|'[^']*'|"[^"]*")*\)/gi, 'url()')
    .replace(/'[^']*'|"[^"]*"/g, '""');
}

/**
 * @param {string} value CSS value text
 * @returns {string[]} raw color literals in source order (functions as `name(`)
 */
export function rawColors(value) {
  return [...withoutOpaqueText(value).matchAll(RAW_COLOR)].map((match) => match[0]);
}

/** Tailwind utilities whose value is a theme color. */
const COLOR_UTILITIES =
  'bg|text|border(?:-[xytrblse])?|outline|ring(?:-offset)?|divide|fill|stroke|accent|caret|decoration|shadow|inset-shadow|inset-ring|drop-shadow|text-shadow|placeholder|from|via|to';
/** Built-in Tailwind 4 palette families (tailwindcss/theme.css `--color-<family>-<step>`). */
const PALETTE_FAMILIES =
  'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe';
const PALETTE_UTILITY = new RegExp(
  `^-?(?:${COLOR_UTILITIES})-(?:(?:${PALETTE_FAMILIES})-(?:50|[1-9]00|950)|black|white)(?:/\\S+)?$`,
);

/** Splits `hover:md:bg-red-500` at top-level colons and returns the utility part. */
function utilityOf(token) {
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index += 1) {
    const char = token[index];
    if (char === '[' || char === '(') depth += 1;
    else if (char === ']' || char === ')') depth -= 1;
    else if (char === ':' && depth === 0) start = index + 1;
  }
  return token.slice(start).replace(/^!|!$/g, '');
}

/**
 * Finds class tokens that bypass theme tokens: built-in palette utilities
 * (`text-red-500`, `bg-white`) and arbitrary values or properties containing a raw
 * color (`bg-[#234223]`, `shadow-[0_0_0_1px_rgb(0_0_0)]`, `[color:tomato]`).
 *
 * @param {string} classList whitespace-separated class text
 * @returns {string[]} offending class tokens
 */
export function rawColorClasses(classList) {
  return classList
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => {
      const utility = utilityOf(token);
      if (PALETTE_UTILITY.test(utility)) return true;
      return [...utility.matchAll(/\[([^\]]*)\]/g)].some(([, content]) =>
        rawColors(content.replace(/^[a-z-]+:/, '').replace(/_/g, ' ')).length > 0,
      );
    });
}
