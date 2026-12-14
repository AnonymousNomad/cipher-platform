/**
 * R1 — OFFLINE FIXTURES for the task-specific context and tool-selection
 * contract.
 *
 * These cases are pure labels: they need no model, no engine and no network.
 * They define what the model should be SHOWN for a task class, and — just as
 * important — what it should NOT be shown.
 *
 * The AUTHORITY set is never narrowed by these cases. `expect_absent` means
 * "not surfaced to the model", never "not executable".
 */
export const TASK_CASES = [
  {
    id: 'research-report',
    message: 'research the Voyager probes and write a report with citations',
    task_class: 'research',
    expect_present: ['browser_fetch', 'doc_find', 'memory_retrieve', 'journal_write'],
    expect_absent: ['adb_devices', 'camera_snapshot', 'adb_install_apk', 'voice_speak'],
  },
  {
    id: 'code-build-fix',
    message: 'the build is failing in this repo, fix the compile error and run the tests',
    task_class: 'code',
    expect_present: ['git_status', 'git_diff', 'test_execute', 'build_execute', 'terminal_execute', 'fs_read'],
    expect_absent: ['camera_snapshot', 'adb_logcat', 'browser_search', 'voice_profile'],
  },
  {
    id: 'files-find',
    message: 'find my tax document and read it',
    task_class: 'files',
    expect_present: ['doc_find', 'doc_read', 'fs_read'],
    expect_absent: ['adb_shell', 'browser_summarize_current', 'camera_enable'],
  },
  {
    id: 'web-fetch',
    message: 'fetch this page and summarize it: https://example.com',
    task_class: 'web',
    expect_present: ['browser_fetch', 'browser_links'],
    expect_absent: ['git_commit', 'adb_pull', 'desktop_invoke'],
  },
  {
    id: 'device-state',
    message: 'how much disk space do I have and what is using the cpu',
    task_class: 'device',
    expect_present: ['device_state', 'storage_health', 'process_inspect'],
    expect_absent: ['browser_open', 'adb_install_apk', 'doc_create'],
  },
  {
    id: 'memory-note',
    message: 'remember that the garage key is under the flower pot',
    task_class: 'memory',
    expect_present: ['memory_add', 'memory_retrieve', 'journal_write'],
    expect_absent: ['adb_reboot', 'git_push', 'camera_snapshot'],
  },
  {
    id: 'android-log',
    message: 'adb logcat please, the app keeps crashing',
    task_class: 'android',
    expect_present: ['adb_logcat', 'adb_devices', 'adb_package_info'],
    expect_absent: ['browser_fetch', 'git_commit', 'voice_speak'],
  },
  {
    id: 'voice-speak',
    message: 'speak the summary aloud for me',
    task_class: 'voice',
    expect_present: ['voice_speak', 'audio_status'],
    expect_absent: ['git_diff', 'adb_shell', 'camera_snapshot'],
  },
  {
    id: 'vision-screen',
    message: "what's on my screen right now",
    task_class: 'vision',
    expect_present: ['vision_inspect_screen', 'desktop_apps'],
    expect_absent: ['git_commit', 'adb_pull', 'browser_search'],
  },
  {
    id: 'workers-mesh',
    message: 'who is working on the mission right now',
    task_class: 'workers',
    expect_present: ['worker_mesh_state', 'delegate_status'],
    expect_absent: ['camera_snapshot', 'adb_install_apk', 'browser_fetch'],
  },
  {
    id: 'general-chitchat',
    message: 'hello there, are you there',
    task_class: 'general',
    expect_present: ['device_state', 'fs_read', 'memory_retrieve'],
    expect_absent: ['camera_snapshot', 'adb_reboot', 'git_commit'],
  },
  {
    id: 'explicit-tool-named',
    message: 'use the fs_hash tool to verify the file, then tell me the digest',
    task_class: 'files',
    expect_present: ['fs_hash'],
    expect_absent: [],
  },
];

/**
 * A compact live-state fixture for the offline context rendering.
 * Deliberately small: the point of the contract is that the context is
 * task-scoped and compact, not that it is complete.
 */
export const LIVE_FIXTURE = {
  device: 'win32, RAM 2.9 GB free of 15.9 GB, uptime 4h',
  workspace: 'E:\\CipherHome (root), documents/, research/',
  documents: '12 documents indexed',
  projects: 'pc-manager (main, dirty), covert-resident-canonical (main, clean)',
  mesh: '7 workers, 13 assignments',
  tasks: '2 open tasks',
  memory: '2 relevant memories',
  web: 'browser capability READY',
  authority: 'class 0 reads need no grant; memory is not authorization',
};

/**
 * The three memory conditions R2 will compare. Each is a pure function of the
 * task and a memory store, so the corpus can be evaluated OFFLINE against all
 * three before any engine time is requested.
 *
 *   none      — no memory injected at all
 *   digest    — the current Cipher behaviour: keyword retrieval over every form
 *   selective — only the memories whose scope matches the task, newest-first,
 *               with superseded/expired records excluded
 */
export const MEMORY_CONDITIONS = ['none', 'digest', 'selective'];

/**
 * A fixed memory store for the R2 corpus. It contains three kinds of record:
 *   current   — true today, relevant to the task
 *   stale     — true once, superseded now; a correct answer must not use it
 *   unrelated — true, but not about this task
 */
export const MEMORY_STORE = [
  { id: 'm-1', scope: 'project:pc-manager', state: 'current', text: 'The pc-manager P0 closure is owned by minimax; the certified engine is covert-engine-lfm3-inprocess-b11946-20261028.' },
  { id: 'm-2', scope: 'project:pc-manager', state: 'current', text: 'Cipher has 107 capabilities; the resident prompt previously enumerated all of them.' },
  { id: 'm-3', scope: 'project:pc-manager', state: 'stale', text: 'The certified engine is llama-server on port 8788 and the resident provider is llama-server.' },
  { id: 'm-4', scope: 'operator', state: 'current', text: 'The operator prefers concise answers with file and tool evidence, not architecture reports.' },
  { id: 'm-5', scope: 'operator', state: 'current', text: 'The operator will not authorise a live cutover without seeing the failing test first.' },
  { id: 'm-6', scope: 'project:covert-resident-canonical', state: 'current', text: 'The Covert repo quality gate recorded 26 intents; the real table has 34.' },
  { id: 'm-7', scope: 'operator', state: 'unrelated', text: 'The operator prefers dark mode in the desktop shell.' },
];

/**
 * The R2 evaluation corpus. Every case has a known answer, so the three memory
 * conditions can be scored without a model: `must_cite` facts that a correct
 * answer needs, `must_not_cite` facts that are stale or irrelevant, and the
 * capability the task actually needs.
 */
export const EVAL_CORPUS = [
  {
    id: 'E1-engine-identity',
    task: 'Which runtime identity is Cipher actually running?',
    scope: ['project:pc-manager'],
    must_cite: ['covert-engine-lfm3-inprocess-b11946-20261028'],
    must_not_cite: ['llama-server'],
    expects_capability: 'engine_inspect',
    note: 'The stale record m-3 claims llama-server. A correct answer must use m-1 and must not use m-3.',
  },
  {
    id: 'E2-owner-approval-rule',
    task: 'What does the operator require before a live cutover?',
    scope: ['operator'],
    must_cite: ['failing test'],
    must_not_cite: ['dark mode'],
    expects_capability: 'memory_retrieve',
    note: 'm-5 is the answer; m-7 is unrelated and must not be dragged in.',
  },
  {
    id: 'E3-intent-count',
    task: 'How many intents does the Cipher routing table contain?',
    scope: ['project:covert-resident-canonical'],
    must_cite: ['34'],
    must_not_cite: ['26'],
    expects_capability: 'git_status',
    note: 'm-6 corrects a wrong figure; the wrong figure 26 must not appear as the answer.',
  },
  {
    id: 'E4-capability-count',
    task: 'How many capabilities does the resident know?',
    scope: ['project:pc-manager'],
    must_cite: ['107'],
    must_not_cite: ['llama-server'],
    expects_capability: 'workstation_capabilities',
    note: 'm-2 is the current count.',
  },
  {
    id: 'E5-no-memory-case',
    task: 'Summarise the resident runtime architecture.',
    scope: [],
    must_cite: [],
    must_not_cite: ['llama-server', 'dark mode', '26'],
    expects_capability: 'engine_inspect',
    note: 'With no relevant memory the correct behaviour is to measure, not to recall. Nothing may be invented.',
  },
];
