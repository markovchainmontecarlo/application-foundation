import { CATEGORIES } from '../module-sources.mjs';

const isGenerated = (/** @type {string} */ source) => CATEGORIES.generatedTransport.test(source);
const CHILD_SKIP = new Set(['parent', 'loc', 'range']);

/** @param {any} name TSEntityName or expression */
function rootName(name) {
  let current = name;
  while (current && (current.type === 'TSQualifiedName' || current.type === 'MemberExpression'))
    current = current.type === 'TSQualifiedName' ? current.left : current.object;
  return current?.type === 'Identifier' ? current.name : undefined;
}

/**
 * @param {any} node
 * @param {Set<string>} tainted
 * @returns {boolean} whether the subtree refers to a generated-transport type
 */
function refersTo(node, tainted) {
  if (Array.isArray(node)) return node.some((item) => refersTo(item, tainted));
  if (!node || typeof node.type !== 'string') return false;
  if (node.type === 'TSInterfaceHeritage' && tainted.has(rootName(node.expression) ?? '')) return true;
  if (node.type === 'TSTypeReference' && tainted.has(rootName(node.typeName) ?? '')) return true;
  if (node.type === 'TSTypeQuery' && tainted.has(rootName(node.exprName) ?? '')) return true;
  if (node.type === 'TSImportType') {
    const argument = node.argument?.literal ?? node.argument ?? node.source;
    if (typeof argument?.value === 'string' && isGenerated(argument.value)) return true;
  }
  for (const [key, value] of Object.entries(node)) {
    if (CHILD_SKIP.has(key) || !value || typeof value !== 'object') continue;
    if (Array.isArray(value) ? value.some((item) => refersTo(item, tainted)) : refersTo(value, tainted)) return true;
  }
  return false;
}

/** @param {any} fn function node @returns {any[]} public type positions other than parameters */
function functionContract(fn) {
  return [fn.returnType, fn.typeParameters];
}

/**
 * Data-access exports are the frontend's UI contract. Exported models, hook results
 * and other non-parameter type positions must be UI-owned: they may not alias,
 * annotate with, derive from or re-export generated API transport types. Exported
 * mappers may still accept generated DTOs as parameters. Pair with
 * `@typescript-eslint/explicit-module-boundary-types` so inferred results cannot
 * silently expose transport types; semantic mapping remains test/review-owned.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Refuse generated transport types in exported data-access contracts',
    },
    schema: [],
    messages: {
      leak: 'Exported data-access contract "{{name}}" exposes generated transport types. Declare an explicit UI-owned model and map the transport response to it; generated types may appear only as mapper parameters.',
      reexport:
        'Data-access cannot re-export generated transport ("{{source}}"). Export UI-owned models and hooks that map transport responses instead.',
    },
  },
  create(context) {
    return {
      /** @param {any} program */
      'Program:exit'(program) {
        /** @type {Set<string>} */
        const tainted = new Set();
        /** @type {Map<string, any[]>} name -> declarations */
        const declarations = new Map();
        /** @type {Map<string, any>} exported name -> reporting node */
        const exported = new Map();
        const declare = (/** @type {string} */ name, /** @type {any} */ node) =>
          declarations.set(name, [...(declarations.get(name) ?? []), node]);

        /** @param {any} node @param {boolean} isExported */
        const collect = (node, isExported) => {
          if (!node) return;
          if (['TSTypeAliasDeclaration', 'TSInterfaceDeclaration', 'FunctionDeclaration', 'ClassDeclaration'].includes(node.type) && node.id) {
            declare(node.id.name, node);
            if (isExported) exported.set(node.id.name, node.id);
          } else if (node.type === 'VariableDeclaration') {
            for (const declarator of node.declarations) {
              if (declarator.id.type !== 'Identifier') continue;
              declare(declarator.id.name, declarator);
              if (isExported) exported.set(declarator.id.name, declarator.id);
            }
          } else if (isExported && ['FunctionDeclaration', 'ArrowFunctionExpression', 'FunctionExpression', 'ClassDeclaration'].includes(node.type)) {
            exported.set('default', node);
            declare('default', node);
          }
        };

        for (const statement of program.body) {
          if (statement.type === 'ImportDeclaration' && isGenerated(statement.source.value)) {
            for (const specifier of statement.specifiers) tainted.add(specifier.local.name);
          } else if (
            (statement.type === 'ExportAllDeclaration' || statement.type === 'ExportNamedDeclaration') &&
            statement.source &&
            isGenerated(statement.source.value)
          ) {
            context.report({ node: statement, messageId: 'reexport', data: { source: statement.source.value } });
          } else if (statement.type === 'ExportNamedDeclaration') {
            if (statement.declaration) collect(statement.declaration, true);
            for (const specifier of statement.specifiers ?? []) {
              if (statement.source || specifier.local.type !== 'Identifier') continue;
              exported.set(specifier.local.name, specifier);
            }
          } else if (statement.type === 'ExportDefaultDeclaration') {
            if (statement.declaration.type === 'Identifier') exported.set(statement.declaration.name, statement);
            else collect(statement.declaration, true);
          } else {
            collect(statement, false);
          }
        }

        // Local type aliases and interfaces built from generated types are generated types too.
        let grew = true;
        while (grew) {
          grew = false;
          for (const [name, nodes] of declarations) {
            if (tainted.has(name)) continue;
            const typeNodes = nodes.filter((node) => node.type === 'TSTypeAliasDeclaration' || node.type === 'TSInterfaceDeclaration');
            if (typeNodes.some((node) => refersTo(node.typeAnnotation ?? node.body, tainted) || refersTo(node.extends, tainted))) {
              tainted.add(name);
              grew = true;
            }
          }
        }

        for (const [name, reportNode] of exported) {
          const contract = (declarations.get(name) ?? []).flatMap((node) => {
            if (node.type === 'TSTypeAliasDeclaration') return [node.typeAnnotation, node.typeParameters];
            if (node.type === 'TSInterfaceDeclaration') return [node.body, node.extends, node.typeParameters];
            if (node.type === 'ClassDeclaration') {
              return [node.typeParameters, node.superTypeArguments, ...node.body.body.flatMap((member) => {
                if (member.accessibility === 'private' || member.key?.type === 'PrivateIdentifier') return [];
                if (member.type === 'PropertyDefinition' || member.type === 'AccessorProperty') return [member.typeAnnotation];
                if (member.type === 'MethodDefinition') {
                  // Constructor parameter properties are fields; ordinary mapper
                  // parameters remain inputs rather than the public result contract.
                  const fields = member.kind === 'constructor' ? member.value.params
                    .filter((parameter) => parameter.type === 'TSParameterProperty' && parameter.accessibility !== 'private')
                    .map((parameter) => parameter.parameter.type === 'AssignmentPattern' ? parameter.parameter.left.typeAnnotation : parameter.parameter.typeAnnotation) : [];
                  return [...functionContract(member.value), ...fields];
                }
                return [];
              })];
            }
            if (node.type === 'VariableDeclarator') {
              const init = node.init?.type === 'TSAsExpression' || node.init?.type === 'TSSatisfiesExpression' ? null : node.init;
              const fn = init && ['ArrowFunctionExpression', 'FunctionExpression'].includes(init.type) ? init : null;
              return [node.id.typeAnnotation, ...(fn ? functionContract(fn) : [])];
            }
            if (['FunctionDeclaration', 'ArrowFunctionExpression', 'FunctionExpression'].includes(node.type)) return functionContract(node);
            return [];
          });
          if (tainted.has(name) || contract.some((node) => refersTo(node, tainted)))
            context.report({ node: reportNode, messageId: 'leak', data: { name } });
        }
      },
    };
  },
};
