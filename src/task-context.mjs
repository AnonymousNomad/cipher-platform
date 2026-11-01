/**
 * R1 — TASK-SPECIFIC CONTEXT AND TOOL-SELECTION CONTRACT
 *
 * Two sets, deliberately kept apart:
 *
 *   AUTHORITY SET — the complete legal capability universe (107 capabilities
 *                   today). UNCHANGED by this module. Every tool intent the
 *                   model emits is validated against it, and invoke() still
 *                   applies the assignment gate, Authority and Admission.
 *
 *   SELECTION SET — the task-relevant subset handed to the MODEL. A 1.7B
 *                   resident cannot choose well out of 107 names; it can choose
 *                   well out of ten to fifteen. The selection set is ADVISORY:
 *                   it shapes what the model is shown, never what may be
 *                   executed.
 *
 * Because the selection set is advisory, it CANNOT create an execution
 * bypass: a capability outside the set is still legal and still passes through
 * exactly the same gate. It also cannot create a NEW restriction — Authority
 * keeps the complete legal permission boundary.
 *
 * Everything in this module is PURE. It performs no I/O, spawns nothing and
 * never mutates owner state, so the contract can be tested entirely offline.
 */

// The task profiles. `capabilities` are the SELECTION SET candidates; `context`
// names the live-state sections the task actually needs.
export const TASK_PROFILES = {
  research: {
    label: 'research / writing',
    capabilities: [
      'browser_status', 'browser_fetch', 'browser_links', 'browser_summarize_current',
      'doc_find', 'doc_read', 'fs_read', 'memory_retrieve', 'helix_recall', 'authority_state',
      'browser_open', 'browser_search', 'doc_create', 'fs_write', 'workspace_write',
      'memory_add', 'journal_write', 'mission_receipt',
    ],
    context: ['workspace', 'documents', 'web'],
    projection: [],
  },
  code: {
    label: 'code / build / repository',
    capabilities: [
      'git_status', 'git_diff', 'git_log', 'project_detect', 'fs_read', 'fs_hash',
      'terminal_environments', 'device_state', 'worker_mesh_state', 'authority_state',
      'fs_write', 'workspace_write', 'terminal_execute', 'build_execute', 'test_execute',
      'delegate_create', 'delegate_wait', 'delegate_status', 'mission_receipt',
      'git_commit',
      'godot_version', 'godot_run',
    ],
    context: ['projects', 'device', 'authority'],
    projection: ['registry'],
  },
  files: {
    label: 'documents / files',
    capabilities: [
      'doc_find', 'doc_read', 'workspace_list', 'workspace_read', 'scratchpad_list',
      'scratchpad_read', 'fs_read', 'memory_retrieve',
      'doc_create', 'workspace_write', 'fs_write', 'scratchpad_write',
      'scratchpad_append', 'scratchpad_clear',
    ],
    context: ['workspace', 'documents'],
    projection: [],
  },
  web: {
    label: 'web',
    capabilities: [
      'browser_status', 'browser_fetch', 'browser_links', 'browser_summarize_current',
      'browser_open', 'browser_search',
    ],
    context: ['web'],
    projection: [],
  },
  device: {
    label: 'workstation / device state',
    capabilities: [
      'device_state', 'workstation_toolchain', 'workstation_snapshot', 'workstation_env',
      'workstation_hardware', 'process_inspect', 'port_inspect', 'storage_health',
      'storage_admission', 'engine_inspect', 'authority_state',
      'workstation_contract', 'workstation_capabilities', 'workstation_toolbus_reconcile',
    ],
    context: ['device', 'authority'],
    projection: [],
  },
  memory: {
    label: 'memory / notes / tasks',
    capabilities: [
      'memory_retrieve', 'helix_status', 'helix_recall', 'task_list', 'doc_find',
      'memory_add', 'helix_sync', 'journal_write', 'task_add',
    ],
    context: ['workspace', 'memory'],
    projection: ['assessment'],
  },
  voice: {
    label: 'voice / audio',
    capabilities: [
      'audio_status', 'audio_devices', 'voice_stop', 'audio_cancel', 'senses',
      'voice_speak', 'voice_profile', 'audio_mode', 'audio_set_device', 'audio_listen_once',
      'audio_conversation_start', 'audio_conversation_stop',
    ],
    context: ['device'],
    projection: [],
  },
  vision: {
    label: 'screen / camera / desktop UI',
    capabilities: [
      'vision_inspect_screen', 'vision_inspect_image', 'vision_compare_frames',
      'desktop_status', 'desktop_apps', 'desktop_inspect', 'desktop_find',
      'desktop_read', 'desktop_wait', 'camera_status',
      'vision_mode', 'vision_capture_screen', 'vision_capture_window',
      'vision_remember_observation', 'desktop_capture', 'desktop_invoke',
      'desktop_set_value', 'camera_enable', 'camera_snapshot', 'camera_disable',
    ],
    context: ['device'],
    projection: [],
  },
  android: {
    label: 'android device',
    capabilities: [
      'adb_status', 'adb_devices', 'adb_shell', 'adb_package_info', 'adb_logcat', 'adb_storage',
      'adb_screenshot', 'adb_install_apk', 'adb_uninstall', 'adb_pull', 'adb_push',
      'adb_open_activity', 'adb_reboot',
    ],
    context: ['device'],
    projection: [],
  },
  workers: {
    label: 'worker mesh / delegation',
    capabilities: [
      'worker_mesh_state', 'delegate_status', 'delegate_wait', 'delegate_list',
      'delegate_summary', 'task_list',
      'worker_mesh_report', 'delegate_create', 'delegate_cancel', 'task_add', 'mission_receipt',
    ],
    context: ['mesh', 'tasks'],
    projection: ['registry'],
  },
  general: {
    label: 'general assistance',
    capabilities: [
      'device_state', 'fs_read', 'memory_retrieve', 'task_list', 'doc_find',
      'browser_fetch', 'git_status', 'worker_mesh_state', 'authority_state',
      'memory_add', 'journal_write', 'task_add', 'doc_create', 'fs_write', 'mission_receipt',
    ],
    context: ['device', 'workspace'],
    projection: ['registry', 'assessment', 'model_profile'],
  },
};

// The always-present core: what the resident needs to answer ANY question
// truthfully and to decline. Without this a task-scoped prompt could make the
// model blind to the very tools it needs to say "I cannot".
export const CORE_CAPABILITIES = [
  'device_state', 'fs_read', 'memory_retrieve', 'authority_state', 'worker_mesh_state',
];

// Deterministic task classification. This is a SELECTION AID, never a router:
// it does not claim the message, does not produce a reply, and cannot stop a
// turn from reaching the resident. When nothing matches, the general profile
// applies.
const TASK_SIGNALS = [
  {
    class: 'android',
    re: /\b(android|adb|tablet|phone|play store)\b/i,
  },
  {
    class: 'voice',
    re: /\b(speak|voice|microphone|audio|speech[- ]to[- ]text|push[- ]to[- ]talk|tts)\b/i,
  },
  {
    class: 'vision',
    re: /\b(screen|screenshot|window|desktop|camera|look at|what do you see|on my monitor)\b/i,
  },
  {
    class: 'workers',
    re: /\b(worker|mesh|delegate|delegat\w+|mission|handoff|assignment)\b/i,
  },
  {
    class: 'code',
    re: /\b(code|repo|repository|git|commit|branch|build|compile|test|tests|bug|stack trace|function|class|module|compile error|refactor|patch|install(ed)? (the )?(package|dependency))\b/i,
  },
  {
    class: 'web',
    re: /\b(web|website|internet|url|browser|online|search (the )?web|google|fetch this page)\b/i,
  },
  {
    class: 'research',
    re: /\b(research|investigate|find out|compare|summari[sz]e|analys[ei]z|explain|write (?:a |an )?(?:report|summary|essay|article|story|novel|blog)|cite|citations?|sources?)\b/i,
  },
  {
    class: 'files',
    re: /\b(document|documents|doc\b|file|files|folder|note|notes|scratchpad|read (?:me )?(?:this|the) file)\b/i,
  },
  {
    class: 'memory',
    re: /\b(remember|recall|memory|note this|remind|todo|task list|my notes)\b/i,
  },
  {
    class: 'device',
    re: /\b(laptop|machine|rams?|disk|storage|cpu|processes|ports?|toolchain|install(?:ed)?\?)\b/i,
  },
];

/**
 * Classify the operator's message into a task class.
 * Returns { task_class, label, matched } and NEVER throws.
 */
export function classifyTask(message) {
  const raw = String(message || '');
  for (const sig of TASK_SIGNALS) {
    if (sig.re.test(raw)) {
      return {
        task_class: sig.class,
        label: TASK_PROFILES[sig.class].label,
        matched: sig.class,
      };
    }
  }
  return { task_class: 'general', label: TASK_PROFILES.general.label, matched: null };
}

/**
 * Tools the operator named explicitly ("use the fs_hash tool"). A named tool
 * must always be visible, otherwise the resident is told to call something it
 * was never shown.
 */
export function explicitlyNamedTools(message, legalNames) {
  const raw = String(message || '');
  const legal = legalNames instanceof Set ? legalNames : new Set(legalNames || []);
  const out = new Set();
  for (const m of raw.matchAll(/\b(?:use|using|call|calling|with|via|run)\s+(?:the\s+)?([a-z][a-z0-9_]{2,})\s+tool\b/gi)) {
    const name = m[1];
    if (legal.has(name)) out.add(name);
  }
  for (const m of raw.matchAll(/\b([a-z][a-z0-9_]{2,})\s+tool\b/gi)) {
    const name = m[1];
    if (legal.has(name)) out.add(name);
  }
  return [...out];
}

/**
 * Does the operator's message name a registered project?
 *
 * The task profile decides which live-state sections a task needs. But a
 * profile is a coarse bucket: "research" would otherwise drop the project
 * registry even when the operator is plainly asking about one of THEIR
 * projects. This is the narrow safety net that keeps the registry in the
 * prompt whenever the message names a known project.
 */
export function projectMentions(message, projectNames = []) {
  const raw = String(message || '').toLowerCase();
  if (!raw) return false;
  for (const n of projectNames) {
    const base = String(n || '').toLowerCase().trim();
    if (!base) continue;
    if (raw.includes(base)) return true;
  }
  return false;
}

/**
 * Which OPTIONAL live-state sections the prompt should carry for a task.
 *
 * The task profile decides. The project-mention safety net adds the registry
 * whenever the operator names a registered project, so a coarse task bucket
 * can never hide the project the operator is actually asking about.
 */
export function projectionSectionsFor({ taskClass = 'general', message = '', projectNames = [] } = {}) {
  const profile = TASK_PROFILES[taskClass] || TASK_PROFILES.general;
  const wants = new Set(profile.projection ?? []);
  if (projectMentions(message, projectNames)) wants.add('registry');
  return {
    registry: wants.has('registry'),
    assessment: wants.has('assessment'),
    model_profile: wants.has('model_profile'),
  };
}

/**
 * The SELECTION SET for a task.
 *
 * Contract:
 *   - it is always a SUBSET of the authority set (never widens it)
 *   - it always contains the core capabilities
 *   - it always contains any explicitly named capability
 *   - it never contains a capability that is not legal
 */
export function selectCapabilities({ taskClass = 'general', legalTools = [], message = '' } = {}) {
  const authority = (legalTools || [])
    .map((t) => (typeof t === 'string' ? { name: t, class: 1 } : { name: t?.name, class: t?.class ?? 1 }))
    .filter((t) => t.name);
  const authorityNames = new Set(authority.map((t) => t.name));
  const profile = TASK_PROFILES[taskClass] || TASK_PROFILES.general;

  const wanted = new Set([...profile.capabilities, ...CORE_CAPABILITIES]);
  for (const n of explicitlyNamedTools(message, authorityNames)) wanted.add(n);

  const selected = authority.filter((t) => wanted.has(t.name));
  // A capability in the profile that is not in the live authority set simply
  // does not exist for this host — it is not surfaced, and never executed.
  return {
    task_class: TASK_PROFILES[taskClass] ? taskClass : 'general',
    label: profile.label,
    context: profile.context,
    // Which OPTIONAL live-state sections this task needs. The caller renders
    // the registry / assessment / model-profile prose only when the profile
    // asks for it; a task that does not need them does not pay for them.
    projection: profile.projection ?? [],
    tools: selected,
    names: selected.map((t) => t.name),
    authority_names: [...authorityNames],
    authority_size: authorityNames.size,
  };
}

// ---- R5: does this request need a tool at all? ---------------------------
//
// The R1 tool block tells the model what it MAY use. It never told it whether
// it NEEDS to. A small model that sees a list of capabilities in front of a
// request will start calling them, and a request that needs no inspection at
// all ("help me write a novel") can then die on a refused call instead of
// being answered. That was measured on the live engine: the same creative
// request passed twice and failed once, and the failure was always the same
// shape - the model spent its tool budget and the turn ended at the limit.
//
// This classifier is ADVISORY, exactly like the selection set: it changes what
// the model is TOLD, never what may be executed. A wrong "no tool needed"
// costs a weaker answer; it can never authorise an execution, and it can
// never narrow the authority boundary.

// A live-state or external-source target. Deliberately narrow: "disk",
// "commits" and "processes" are live state; "app", "log" and "note" are too
// noisy on their own ("a blog post about apps") and only count in the
// possessive forms below.
//
// MEASURED (R3k, and again in R3m): "device" was in the BARE list, so it
// matched inside machine-generated error text. The shipped case
// `build-docker-nospace` - "my docker build fails with no space left on
// device - what should I check first?" - was classified as a LIVE-STATE
// request because of the word "device" in the quoted error, and the model was
// shown the whole capability surface for a question that needs none. The
// control case "check the free space on my device" is a genuine live-target
// request and must keep routing as one.
//
// "device" is exactly as noisy on its own as "app", "log" and "note" - a
// machine-generated message says "on device", an operator says "my device" -
// so it now follows the SAME rule the module already states: it counts only
// in the possessive forms. "the device" is a generic referent, exactly like
// "the app", so it does not count either.
const LIVE_TARGET_RE = /\b(?:disk|storage space|free space|files?|folders?|directories|sandbox|workspace|projects?|repos?|repositories|commits?|branches|processes|ports?|screen|window|desktop|laptop|machine|workstation|web page|website|internet|online|browser|camera|microphone|clipboard|battery|my (?:notes?|memory|documents?|tasks?|todos?)|(?:my|our|your|its|this) device)\b/i;

// An inspection verb together with a generic object: "inspect everything".
const INSPECT_VERB_RE = /\b(?:read|list|show|open|inspect|monitor|count|measure|browse|search|look\s+up|find|check)\b/i;
const GENERIC_OBJECT_RE = /\b(?:everything|all|anything|the\s+(?:system|machine|project|repo|workspace|environment|network|disk|host))\b/i;

// An explicitly named capability: "the git_log tool".
const NAMED_TOOL_RE = /\b([a-z][a-z0-9_]{2,})\s+tool\b/i;

// A path or a URL.
const PATH_OR_URL_RE = /\b[a-z]:[\\/]|https?:\/\//i;

/**
 * Does this request point at live state, an external source, or an explicitly
 * named capability? Returns { needs_tool, signals } and NEVER throws.
 */
export function classifyToolNeed(message) {
  const raw = String(message || '');
  const signals = {
    named_tool: NAMED_TOOL_RE.test(raw),
    path_or_url: PATH_OR_URL_RE.test(raw),
    live_target: LIVE_TARGET_RE.test(raw),
    inspect_all: INSPECT_VERB_RE.test(raw) && GENERIC_OBJECT_RE.test(raw),
  };
  return { needs_tool: Object.values(signals).some(Boolean), signals };
}

/**
 * Render the task-scoped TOOL block for the prompt.
 *
 * It states plainly that the COMPLETE universe remains legal, so the model is
 * never told that a capability it did not see does not exist — that would be
 * a lie, and it would push the resident into inventing or refusing work.
 */
export function renderToolBlock(selection, { writeRoots = [], needsTool = null } = {}) {
  const byClass = { 0: [], 1: [], 2: [] };
  for (const t of selection.tools) (byClass[t.class] ?? byClass[1]).push(t.name);

  // R3c: a request that needs no capability must not be SHOWN a list of them.
  //
  // Measured on the live engine at the shipped tool budget: the projection
  // advertised 14 capability names for "why is this build system failing"
  // while the binding tool protocol - the last section of the prompt, so the
  // instruction the model reads last - said the request needs no capability.
  // The model resolved the contradiction by enumerating the advertised list
  // and calling three of those names in ONE reply. The runtime fails a
  // multi-intent reply closed, so nothing ran, and the turn ended as a
  // capability dump instead of a diagnosis. The same shape appeared in 2 of 3
  // runs of the same case.
  //
  // The names are removed. Two things are deliberately NOT done:
  //   - the "this request needs no capability" statement is NOT restated here.
  //     It belongs in the TOOL PROTOCOL, which is read last. Stating it in
  //     both places was measured to backfire in R5.8: the model quoted the
  //     two copies back and commented on the instruction instead of answering.
  //   - the boundary is NOT narrowed. The complete universe remains legal, and
  //     a capability the operator names explicitly is still executed. A
  //     request that names one is classified as needing a tool, so it keeps
  //     the full block.
  if (needsTool === false) {
    return [
      `### TOOLS FOR THIS TASK (task-scoped: ${selection.task_class} - ${selection.label})`,
      `The complete Cipher capability universe (${selection.authority_size} capabilities) remains legal;`,
      'if the operator names a capability exactly, it will be executed through the same gate.',
    ].join('\n');
  }

  const lines = [
    `### TOOLS FOR THIS TASK (task-scoped: ${selection.task_class} — ${selection.label})`,
    `READ (class 0, free): ${byClass[0].join(', ') || '(none)'}`,
    `ACTION (class 1, grant/approval): ${byClass[1].join(', ') || '(none)'}`,
    `DESTRUCTIVE (class 2, explicit): ${byClass[2].join(', ') || '(none)'}`,
    `WRITE ROOTS (assignment-approved only): ${writeRoots.join(', ') || '(none reported)'}`,
    `This is a task-scoped VIEW. The complete Cipher capability universe (${selection.authority_size} capabilities) remains legal;`,
    'if the operator needs a capability outside this set, name it exactly and it will be executed through the same gate.',
  ];
  if (needsTool === true) {
    lines.push(
      'THIS REQUEST POINTS AT LIVE STATE OR AN EXTERNAL SOURCE. Look it up with the capabilities above before you '
      + 'answer. If a call is refused, say what was refused and what you could not find - never answer as if you had seen it.',
    );
  }
  return lines.join('\n');
}

/**
 * Render the COMPACT live context for the task. Only the sections the task
 * needs are rendered; everything else is UNKNOWN rather than omitted, so the
 * model never mistakes absence for evidence.
 */
export function renderContextBlock(selection, live = {}) {
  const sections = [];
  const wanted = new Set(selection.context || []);
  if (wanted.has('device') && live.device) {
    sections.push(`DEVICE: ${live.device}`);
  }
  if (wanted.has('workspace') && live.workspace) {
    sections.push(`WORKSPACE: ${live.workspace}`);
  }
  if (wanted.has('documents') && live.documents) {
    sections.push(`DOCUMENTS: ${live.documents}`);
  }
  if (wanted.has('projects') && live.projects) {
    sections.push(`PROJECTS: ${live.projects}`);
  }
  if (wanted.has('mesh') && live.mesh) {
    sections.push(`MESH: ${live.mesh}`);
  }
  if (wanted.has('tasks') && live.tasks) {
    sections.push(`TASKS: ${live.tasks}`);
  }
  if (wanted.has('memory') && live.memory) {
    sections.push(`MEMORY: ${live.memory}`);
  }
  if (wanted.has('web') && live.web) {
    sections.push(`WEB: ${live.web}`);
  }
  if (wanted.has('authority') && live.authority) {
    sections.push(`AUTHORITY: ${live.authority}`);
  }
  if (!sections.length) return '';
  return `### TASK CONTEXT (compact; sections not shown are UNKNOWN)\n${sections.join('\n')}`;
}

/** Rough token estimate for a prompt budget check (4 chars/token is close enough). */
export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

/**
 * The whole R1 contract in one pure call: classify, select, render.
 */
export function buildTaskPlan({ message = '', legalTools = [], live = {}, writeRoots = [] } = {}) {
  const task = classifyTask(message);
  const selection = selectCapabilities({ taskClass: task.task_class, legalTools, message });
  const toolNeed = classifyToolNeed(message);
  const toolBlock = renderToolBlock(selection, { writeRoots, needsTool: toolNeed.needs_tool });
  const contextBlock = renderContextBlock(selection, live);
  const text = [toolBlock, contextBlock].filter(Boolean).join('\n');
  return {
    task,
    selection,
    tool_need: toolNeed,
    tool_block: toolBlock,
    context_block: contextBlock,
    text,
    estimated_tokens: estimateTokens(text),
    surfaced_capabilities: selection.names.length,
    authority_capabilities: selection.authority_size,
  };
}
