/**
 * Derives the architecture lint policy from native Nx project metadata.
 *
 * Project tags are the only source of scope, platform and layer information; there is
 * no separate product list. Every `scope:<name>` tag present in the graph yields a
 * constraint allowing that scope and `scope:shared`, so a newly generated product is
 * protected as soon as its project carries its tag.
 */

export const SHARED_SCOPE = 'scope:shared';

/** Fixed platform direction: frontend and backend meet only in neutral code. */
export const PLATFORM_CONSTRAINTS = [
  { sourceTag: 'platform:frontend', onlyDependOnLibsWithTags: ['platform:frontend', 'platform:neutral'] },
  { sourceTag: 'platform:backend', onlyDependOnLibsWithTags: ['platform:backend', 'platform:neutral'] },
];

/** Pure domain projects depend only on other pure domain projects. */
export const DOMAIN_CONSTRAINT = { sourceTag: 'type:domain', onlyDependOnLibsWithTags: ['type:domain'] };

/**
 * Layer direction by `type:` tag. Frontend: features compose features, UI and data
 * access; data access adapts the generated API client; UI stays presentational.
 * Backend: product API libraries use shared infrastructure; infrastructure stays
 * below APIs. `type:util` holds neutral models/utilities. `type:app` and
 * `type:tool` projects compose freely within their scope/platform constraints.
 */
export const LAYER_CONSTRAINTS = [
  { sourceTag: 'type:feature', onlyDependOnLibsWithTags: ['type:feature', 'type:ui', 'type:data-access', 'type:domain', 'type:util'] },
  { sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:ui', 'type:domain', 'type:util'] },
  { sourceTag: 'type:data-access', onlyDependOnLibsWithTags: ['type:api-client', 'type:domain', 'type:util'] },
  { sourceTag: 'type:api-client', onlyDependOnLibsWithTags: ['type:util'] },
  { sourceTag: 'type:api', onlyDependOnLibsWithTags: ['type:api', 'type:infrastructure', 'type:domain', 'type:util'] },
  { sourceTag: 'type:infrastructure', onlyDependOnLibsWithTags: ['type:infrastructure', 'type:domain', 'type:util'] },
  { sourceTag: 'type:util', onlyDependOnLibsWithTags: ['type:util'] },
];

/** Project types whose `src/styles.css` owns a theme and its primitive palette. */
export const THEME_TYPES = ['type:app', 'type:ui'];

/** Frontend layers that own transport adaptation rather than presentation. */
export const NON_PRESENTATION_TYPES = ['type:data-access', 'type:api-client'];

/**
 * @typedef {{ name: string, root: string, tags: string[] }} PolicyProject
 * @typedef {{ project: string, root: string, reason: string }} PolicyProblem
 * @typedef {{ sourceTag: string, onlyDependOnLibsWithTags: string[] }} DepConstraint
 * @typedef {{
 *   depConstraints: DepConstraint[],
 *   presentationRoots: string[],
 *   domainRoots: string[],
 *   appRoots: string[],
 *   apiRoots: string[],
 *   dataAccessRoots: string[],
 *   frontendRoots: string[],
 *   themes: Array<{ stylesheet: string, primitivePrefix: string }>,
 *   skins: string[],
 *   problems: PolicyProblem[],
 * }} ArchitecturePolicy
 */

/**
 * @param {{ nodes: Record<string, { name: string, data: { root: string, tags?: string[] } }> }} graph
 * @returns {PolicyProject[]}
 */
export function projectsFromGraph(graph) {
  if (!graph || !graph.nodes || Object.keys(graph.nodes).length === 0) {
    throw new Error('the Nx project graph contains no projects');
  }
  return Object.values(graph.nodes)
    .filter((node) => node.data.root !== '.')
    .map((node) => ({ name: node.name, root: node.data.root, tags: node.data.tags ?? [] }))
    .sort((left, right) => left.root.localeCompare(right.root));
}

/**
 * @param {string[]} tags
 * @param {string} prefix
 */
function tagsWithPrefix(tags, prefix) {
  return tags.filter((tag) => tag.startsWith(prefix));
}

/**
 * @param {PolicyProject[]} projects
 * @returns {ArchitecturePolicy}
 */
export function derivePolicy(projects) {
  /** @type {PolicyProblem[]} */
  const problems = [];
  const scopes = new Set();
  for (const project of projects) {
    const scopeTags = tagsWithPrefix(project.tags, 'scope:');
    const platformTags = tagsWithPrefix(project.tags, 'platform:');
    const typeTags = tagsWithPrefix(project.tags, 'type:');
    const missing = [];
    if (scopeTags.length !== 1) missing.push(`exactly one scope:* tag (found ${scopeTags.length})`);
    if (platformTags.length !== 1) missing.push(`exactly one platform:* tag (found ${platformTags.length})`);
    if (platformTags.length === 1 && !['platform:frontend', 'platform:backend', 'platform:neutral'].includes(platformTags[0]))
      missing.push(`a supported platform tag: platform:frontend, platform:backend or platform:neutral (found ${platformTags[0]})`);
    if (typeTags.length !== 1) missing.push(`exactly one type:* tag (found ${typeTags.length})`);
    if (missing.length > 0) {
      problems.push({
        project: project.name,
        root: project.root,
        reason: `Nx project "${project.name}" needs ${missing.join(' and ')} in its project metadata (see the type table in tools/eslint-plugin-architecture/README.md).`,
      });
    }
    for (const scope of scopeTags) scopes.add(scope);
  }
  const scopeConstraints = [...scopes].sort().map((scope) => ({
    sourceTag: scope,
    onlyDependOnLibsWithTags: scope === SHARED_SCOPE ? [SHARED_SCOPE] : [scope, SHARED_SCOPE],
  }));
  const rootsWith = (/** @type {(tags: string[]) => boolean} */ test) =>
    projects.filter((project) => test(project.tags)).map((project) => project.root);
  const frontend = (/** @type {string[]} */ tags) => tags.includes('platform:frontend');
  return {
    depConstraints: [...scopeConstraints, ...PLATFORM_CONSTRAINTS, DOMAIN_CONSTRAINT, ...LAYER_CONSTRAINTS],
    presentationRoots: projects
      .filter(
        (project) =>
          project.tags.includes('platform:frontend') &&
          !project.tags.some((tag) => NON_PRESENTATION_TYPES.includes(tag)),
      )
      .map((project) => project.root),
    domainRoots: rootsWith((tags) => tags.includes('type:domain')),
    appRoots: rootsWith((tags) => tags.includes('type:app')),
    apiRoots: rootsWith((tags) => tags.includes('type:api')),
    dataAccessRoots: rootsWith((tags) => tags.includes('type:data-access')),
    frontendRoots: rootsWith(frontend),
    themes: projects
      .filter((project) => frontend(project.tags) && project.tags.some((tag) => THEME_TYPES.includes(tag)))
      .flatMap((project) => {
        const [scope] = tagsWithPrefix(project.tags, 'scope:');
        return scope ? [{ stylesheet: `${project.root}/src/styles.css`, primitivePrefix: scope.slice('scope:'.length) }] : [];
      }),
    // Selectable skins: each `src/styles/skins/<id>.css` of a frontend project owns `--<id>-*`.
    skins: rootsWith(frontend).map((root) => `${root}/src/styles/skins/*.css`),
    problems,
  };
}
