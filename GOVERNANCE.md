# Application Foundation development governance

## Current authority and placement

Current accepted requirements live in living OpenSpec specifications under `openspec/specs/<concern>/<area>/<topic>/spec.md`, with `product`, `architecture`, `experience` and `visual` concerns. Each requirement has one owning specification; other owners reference rather than copy it. Behavior without a specification is described by current source, native Nx metadata and executable checks, and is not thereby an accepted requirement. `AGENTS.md` routes contributors and never replaces specifications.

Intended requirement changes are made through an OpenSpec change whose delta specs are synchronized into the living specifications once verified. The active change folder is the temporary working plan and evidence record; it is not authority and is removed after completion rather than archived.

Plans, dated verification reports, discovery notes and agent assertions remain evidence or guidance rather than authority. Git records source history.

## Authority is the implementation target

Development brings implementation into conformance with accepted authority. Authority is not
advisory context or documentation written afterward to justify existing code. Requested outcomes
identify the intended conformance work; plans and task decompositions do not replace the governing
requirements.

## Minimum necessary machinery

Seek the simplest coherent design that fully preserves required behavior, safety, authority, and
evidence. Before adding a mechanism, attempt in order to delete unnecessary behavior, derive rather
than persist, consolidate ownership, reuse a native primitive, keep explicit application-owned
logic, or return a typed refusal. Add the narrowest new mechanism only when those alternatives
cannot preserve the accepted outcome.

Every new abstraction, state owner, registry, coordinator, workflow, compatibility path, lifecycle
model, persistence layer, recovery mechanism, component, recipe, or verification mechanism requires
a current accepted need, a named invariant, an observed capability or ownership gap, and evidence
that a simpler route is insufficient. Evaluate cumulative complexity: several locally reasonable
mechanisms may together create competing truth, fragile coordination, or unnecessary recovery.

Each custom mechanism has one responsibility and one owner. Verification is proportional to the
invariant protected, and no production interface is introduced solely to make testing easier.
Prefer narrow removable exceptions and remove them when their justification disappears. Simplicity
never authorizes dropping required behavior, accepted work, safety guarantees, evidence, or explicit
user intent.

Review total integration burden. A small wrapper or adapter is not simpler when callers must
reconstruct native capabilities or maintained behavior around it. Prefer configuration over another
execution path when configuration expresses the required distinction.

## Default agent capabilities

Provide native file, targeted-edit, search and command capabilities needed to complete an assignment
without repeated permission requests inside its authorized execution environment. Do not impose
blanket read-only modes, command allowlists or reduced replacement toolsets merely because of an
agent's role. Role instructions define the responsibility; environment permissions enforce named
boundaries without creating an additional development procedure.

Broader capability does not authorize provider use, integration, publication, deployment or other
separate effects. Respect explicit restrictions and use native environment controls where available.
Do not claim confinement that the host does not enforce. Resolve missing authentication, inputs,
writable resources and tool capabilities during preparation rather than through avoidable execution
failures. A replacement tool route requires an observed platform gap and must retain efficient editing,
search and command capabilities required by the assignment.

## Technical contract specification

Contracts are predominantly TypeScript, compact tables and concise behavioral clauses. Each contract
has a unique stable identifier, an owner and a composition declaration where relevant. Specify the
following only where applicable:

- public inputs, outputs and integration entry points;
- data meanings, units, ranges, identity, optionality and serialization semantics;
- ownership, mutation, copying and read-side effects;
- preconditions, postconditions and state invariants;
- legal transitions, terminal states and rejected actions;
- expected refusals versus thrown errors, including state preservation on failure;
- asynchronous ordering, cancellation, stale results, concurrency and computation bounds;
- observable effects and their authorization, replay or idempotency obligations;
- dependencies on other canonical contracts.

A contract states the narrowest necessary capability. It does not automatically require a public
export, wrapper, facade, class, factory or identically named implementation type. Exact names are
binding when explicitly selected as a shared integration API. Reuse native platform contracts where
they already satisfy the requirement; avoid restating dependency internals or creating production
interfaces solely for testing. Explanatory reasoning belongs in Architecture.

Stable
identifiers have one owner across the specification. Behavioral guarantees require meaningful
implementation evidence: a specification compiling does not prove that snapshots are immutable,
cancellation works, or failures preserve state. Agents choose verification methods appropriate to the
guarantee; contracts do not require named Test or Review clauses. Verification must remain proportional
to the invariant and must not introduce artificial machinery merely to satisfy the format.

## Authority changes

Governance owns these engineering and effect rules. Update all affected routing, references and verification together with any authority change. Do not change
accepted authority merely to accommodate a nonconforming implementation. Authority changes are
intentional changes, not policy silently established by code, tests or agent reports.

Move rather than duplicate requirements when ownership changes; update AGENTS.md, consumer guidance,
cross-references and verification together. Do not leave an alternate specification or rename
implementation APIs because a document moved. Links, contributor guidance and executable checks must agree.

## Requirement changes and authority commits

For repository work managed through OpenSpec, record intended requirement changes in the active
change before dependent implementation. User instructions and accepted living specifications remain
authoritative; a proposed delta is not accepted merely because an agent wrote it. Implement the
accepted change, then synchronize and verify its living specifications through the repository
completion process. No separate authority-only commit is required by this process.

The task scope identifies the requested outcomes, exclusions, applicable authority and verification.
A referenced diff does not replace complete current authority or grant additional effects. When no
authority change is needed, reference existing authority without creating an empty commit.
Preparation does not authorize committing, pushing, merging, deployment or provider execution;
use the user's applicable authorization for each effect.

## Agent judgment and evidence

Agents interpret requirements, select or author checks, investigate results and judge substantive
acceptance. Deterministic logic executes configured operations, records evidence and enforces named
invariants and bounds. Correctable reporting defects return focused diagnostics; ordinary tool use
or file activity is not universally a blocking failure. Correct an inapplicable or misconfigured
check while preserving verification of its actual requirement. Never waive a demonstrated required
failure, exact-candidate integration condition or authorization boundary to obtain acceptance.

Evidence integrity does not establish sufficiency. A checksum, schema-valid report or successful
command proves only its stated fact. Review disputed claims against authority and source/evidence,
not vote count or recency. Preserve substantive accepted obligations when plans or backlogs change;
new identifiers or repeated acceptance alone are not new progress. Scope further review and browser
verification to affected guarantees and unresolved uncertainty. Missing capability cannot pass.

Applicable authority accumulates across root, ancestor/local and affected dependency/consumer owners;
responsibility determines applicability, not directory ancestry alone. Unrelated owners do not need
blanket rereads. Role instructions and skills supply procedure/context, not permission or
new authority.

Validate proposed updates before replacing usable state. Rejection preserves the last usable state
and the material needed to correct it. Return the relevant input, observed failure and unmet requirement
through the existing bounded correction path. A report-format correction must not unnecessarily rerun
implementation or consume an unrelated implementation-repair allowance. Continue independent
authorized work when another obligation is blocked, retaining the unresolved obligation and consumed
bounds. Exhaustion preserves work and evidence; it proves neither acceptance nor that the work is
unusable, and continuation never silently resets budgets.

Each current application fact and transition has one authoritative owner; derive alternate views,
counts and status projections rather than maintaining independently editable truth. Historical
evidence and caches have explicit freshness and cannot override current state. Consume delegated
responsibilities through their owning contracts. An outer composition repeats assessment only for a
distinct integrated outcome, not as a weaker approximation of judgment already delegated.

Retain native composition and existing configuration seams when adopting maintained source. A fork
requires a named requirement not expressible through those seams and verification of the affected
contract. Source provenance proves transferred bytes, not product correctness. Do not add general
agent supervision or synchronization.

## Product, module and skill contributor routing

Every application, module and skill retains a thin AGENTS.md linking root contributor guidance and its owning product or capability, plus focused verification commands.
SKILL.md remains consumer routing. Neither overrides canonical authority. Additional nested routing requires materially distinct procedures.

## Shared libraries, scaffolding, and generation

Shared libraries own coherent reusable capabilities. Client libraries own intentional differences.
Do not generalize client behavior solely to eliminate similar code. Use existing Nx and framework
primitives before adding wrappers or generators. A local generator captures demonstrated repetition
and composes existing generators where possible.

Derived OpenAPI documents and transport types are regenerated from their authoritative inputs,
never manually patched. Freshness checks must detect stale output. Nx/shadcn scaffolding becomes
application-owned editable source; it has no automatic synchronization contract. Generated migration
SQL is reviewed before application; applied migration history is preserved. Generation never decides
business mappings or promotes discovery hypotheses into requirements.

Before a shared change, identify affected consumers through Nx dependencies and read their applicable
authority. Regenerate contracts, check conformance to current authority, typecheck and verify relevant consumer behavior.
Coordinate affected consumer updates before merge; independently deployed
images retain their release identity. A source patch does not patch deployed applications; rollout tracking is operational guidance outside repository acceptance.

## Components, recipes, and transfer

A source component qualifies only when it owns one independently useful application invariant not already supplied by the selected platform, or one concrete integration responsibility, is complete under a documented contract, and materially improves source selection, ownership or comprehension. Similar syntax and anticipated reuse are insufficient. Pure policy, native framework composition and integration components retain distinct responsibilities; a component must not absorb its consumer's workflow timing, domain policy, lifecycle ownership or effect reconciliation.

Recipes are maintained executable working patterns owned by their user-facing capability or skill. Native usage references demonstrate direct platform behavior; root integration tests establish cross-capability composition. Component qualification is independent from internal sharing: an abstraction introduced mainly to deduplicate implementation requires multiple current consumers. This does not prohibit a complete independently useful component with one current consumer.

A coding agent may transfer a component or recipe as written when its documented contract fits, or adapt it into product-owned source. Transferred or scaffolded source has no automatic synchronization, upgrade or compatibility relationship with its source template. Shared libraries imported within this monorepo remain maintained shared dependencies; they are not transferred copies. Source selection does not authorize installation, provider work, Git effects, publication or deployment. Removal or contract changes update every affected recipe, generator, router, contract seam, focused test and integration consumer together.

## Platform evidence

Version-sensitive claims must be established against current official platform documentation, locked
installed source, and deterministic observed evidence. Exact versions belong in package metadata and
the lockfile rather than authority prose.

Repository-owned machinery requires a named requirement and evidence that direct native platform
composition is insufficient. Do not retain compatibility machinery solely to preserve an obsolete
native API shape.

## Verification and effects

Accepted contracts and executable references must pass complete deterministic verification. Required
checks cannot be waived by an agent. Default verification must not invoke a live provider.

Credentials and available authentication do not authorize provider usage. Live provider execution
requires explicit authorization for that invocation. Secrets and session credentials must never be
committed.

Implementation, local installation, publication, distribution, deployment, and live-provider
execution are separate effects. A verified implementation does not by itself authorize another
effect.

## Application integration burden

Review total application authoring and maintenance work. A small shared library that forces every
consumer to rebuild the same integration is not automatically simpler. Keep reusable behavior complete
for its stated responsibility, without a generic product registry, layout language or deployment
orchestrator. New recipes include a usable default example and executable composition evidence for claimed interchangeability. Review generic prompts, reporting and integration setup that consumers would otherwise reconstruct. Do not enforce arbitrary code line counts or replace real acceptance with placeholders.

## Product discovery

Discovery notes remain hypotheses until accepted. Preserve deliberate client differences. Do not
commit client data. Conformance work uses the requested scope and applicable authority; unrelated
observations remain separate.

Local installation and checks follow the authorized task scope. Production migrations, deployment,
and live external-provider effects require explicit authorization; credentials do not establish it.
Dated operations reports record verification and implementation gaps, not alternative authority.

## Compatibility requires Product authority

Implementation must conform to current accepted authority. Backward compatibility, supported version
coexistence and legacy behavior are required only when explicitly specified in the applicable Product
authority. Do not introduce compatibility layers or retain superseded behavior without such a
requirement. Architecture and Contracts specify how to satisfy a declared compatibility requirement;
they do not invent it. Release identifiers alone do not require simultaneous support for versions.

Update affected consumers to the intended contract. Stale clients, migrations and interrupted releases
require explicit behavior consistent with the product's requirements, not an assumed compatibility
window. Independent deployments may have different release identities; this alone does not obligate
one deployment to serve multiple API or schema versions. Required data preservation and recovery
remain applicable even when legacy contracts are removed.

## Repository conformance scope

Conformance evaluates repository-owned source, generated artifacts, configuration and executable local evidence. Local PostgreSQL, containers, browsers and provider fixtures are included. Live infrastructure state, actual deployment, production account configuration and ongoing operational outcomes are outside this authority's acceptance scope. Local tests must never be represented as production verification.

Missing local prerequisites are reported as verification gaps, not waived checks. Missing production credentials or infrastructure do not block a code-only change. A separately authorized deployment task can use operational guidance and its own explicit acceptance criteria; it is not an implicit extension of repository conformance.

## Dependency and integration verification

Keep one workspace lockfile and coordinated versions by default. Document compatibility exceptions and owners. Evaluate maintenance, security and licensing; verify affected consumers and scan artifacts. Do not use unreviewed force downgrades or suppressions. Installing an SDK does not establish an implemented integration.

Product requirements specify concrete payment and data-lifecycle behavior when implemented. Validate integrations through local services or fixtures with explicit limitations. Production budgets, alert destinations, live backup objectives and deployment inventory belong in the non-authoritative [deployment checklist](docs/operations/production-checklist.md), not code acceptance gates.

## Reusable capability completion

Adding, changing or retiring a reusable capability includes updating its discovery entry and owner usage instructions. Entries distinguish working capabilities from preparation and unresolved product behavior. Generator changes require verification of generated output, including native build/typecheck and dependency routing; template syntax checks alone are insufficient. Documentation indexes link to owners rather than restating their requirements.

## Authority-first authoring

Preparation generates explicit drafts, not accepted requirements or evidence of completion. Generators refuse existing destinations rather than overwrite them. Machine-specific external skill locations belong in local configuration. Discovery and recipe transfer do not authorize personal installation, provider calls or deployment.
