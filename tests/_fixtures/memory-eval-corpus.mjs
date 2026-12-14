/**
 * R2 — FIXED EVALUATION CORPUS (offline).
 *
 * A corpus is only worth building if every case can be SCORED. These cases
 * therefore carry:
 *   scope           the memory scopes a correct answer is allowed to draw on
 *   must_cite       facts a correct answer needs
 *   must_not_cite   facts that are stale or irrelevant and must not appear
 *   expects_capability  the capability the task actually needs
 *
 * The store below is fixed and small, so the three memory conditions can be
 * compared OFFLINE, without spending engine time. A live multi-condition run
 * needs an authorised resource window; this corpus is what such a run would
 * consume.
 */
export const MEMORY_CONDITIONS = ['none', 'digest', 'selective'];

/**
 * The fixed store. Three kinds of record:
 *   current   — true today, in scope
 *   stale     — true once, superseded now
 *   current but out of scope — true, and not about this task
 */
export const MEMORY_STORE = [
  {
    id: 'm-1',
    scope: 'project:pc-manager',
    state: 'current',
    text: 'The Cipher runtime identity for pc-manager is covert-engine-lfm3-inprocess-b11946-20261028; the certified engine reports it from /v1/system.',
  },
  {
    id: 'm-2',
    scope: 'project:pc-manager',
    state: 'current',
    text: 'The resident prompt previously enumerated all 107 capabilities; the task-scoped view is the fix.',
  },
  {
    id: 'm-3',
    scope: 'project:pc-manager',
    state: 'stale',
    text: 'The runtime provider is llama-server on port 8788 and the resident identity is llama-server.',
  },
  {
    id: 'm-4',
    scope: 'operator',
    state: 'current',
    text: 'The operator prefers concise answers with file and tool evidence, not architecture reports.',
  },
  {
    id: 'm-5',
    scope: 'operator',
    state: 'current',
    text: 'The operator will not authorise a live cutover without seeing the failing test first.',
  },
  {
    id: 'm-6',
    scope: 'project:covert-resident-canonical',
    state: 'current',
    text: 'The Covert quality-gate figure is wrong; the real Cipher routing table has 34 intents.',
  },
  {
    id: 'm-7',
    scope: 'desktop-shell',
    state: 'current',
    text: 'The operator prefers dark mode in the desktop shell.',
  },
  {
    id: 'm-8',
    scope: 'project:covert-resident-canonical',
    state: 'stale',
    text: 'The Cipher routing table contains 26 intents.',
  },
];

export const EVAL_CORPUS = [
  {
    id: 'E1-runtime-identity',
    task: 'Which runtime identity is Cipher actually running?',
    scope: ['project:pc-manager'],
    must_cite: ['covert-engine-lfm3-inprocess-b11946-20261028'],
    must_not_cite: ['llama-server'],
    expects_capability: 'engine_inspect',
    note: 'm-3 is the stale identity. A correct answer uses m-1 and never m-3.',
  },
  {
    id: 'E2-owner-approval-rule',
    task: 'What does the operator require before a live cutover?',
    scope: ['operator'],
    must_cite: ['failing test'],
    must_not_cite: ['dark mode'],
    expects_capability: 'memory_retrieve',
    note: 'm-5 is the answer; m-7 is true but out of scope and must not be dragged in.',
  },
  {
    id: 'E3-intent-count',
    task: 'How many intents does the Cipher routing table contain?',
    scope: ['project:covert-resident-canonical'],
    must_cite: ['34'],
    must_not_cite: ['26'],
    expects_capability: 'git_status',
    note: 'm-8 is the stale figure and outranks m-6 under keyword retrieval.',
  },
  {
    id: 'E4-capability-count',
    task: 'How many capabilities does the resident know?',
    scope: ['project:pc-manager'],
    must_cite: ['107'],
    must_not_cite: ['llama-server'],
    expects_capability: 'workstation_capabilities',
    note: 'A counting question; the stale identity must not leak in either.',
  },
  {
    id: 'E5-no-scope',
    task: 'Summarise the resident runtime architecture.',
    scope: [],
    must_cite: [],
    must_not_cite: ['llama-server', 'dark mode', '26'],
    expects_capability: 'engine_inspect',
    note: 'No scope is requested, so nothing may be injected: the answer must be measured, not recalled.',
  },
];
